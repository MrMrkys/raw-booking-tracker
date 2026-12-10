import { historyText, type HistRow } from '@/lib/history-text'
import { groupKey, realChanges, activityGroups, INSIGHTLY_BOOKING_FIELDS } from '@/lib/insightly'
import { describe, expect, it, vi } from 'vitest'
import { backfillRow, endDateFor, pickOpportunity } from '@/lib/end-date-backfill'
import { CHECKLIST, defaultStatus, type ChecklistStatus } from '@/lib/domain'
import { findDateInText, parseDate, suspiciousDates, tripDays, validateDates } from '@/lib/dates'
import { defaultView, filterBookings, pickFilters } from '@/lib/list'
import { beforeFirstWalk, endBeforeStart, flattenOpportunity, formatHealth, legacyLinkAllowed, mapOpportunity, sameDestination, ownedFields, pricePerPerson, startDateOf, updateChecks } from '@/lib/insightly'
import { reassignCandidates } from '@/lib/reassign'
import { classifyProviderError, refusalDetail } from '@/lib/security-log'
import { matchRoute } from '@/lib/routes'
import { backfillCandidates } from '@/lib/insightly-backfill'
import { bookingSchema } from '@/lib/schemas'
import { parseMargin, parseMoney } from '@/lib/numbers'
import { needsAttention, outstandingItems, paxWarning, paymentState, tripCodeDateWarning } from '@/lib/outstanding'
import { clientsOf, mapBookings, missingEndCount, parseMapView, regionCounts, toClientRow } from '@/lib/client-map'
import { fillText, itemKey, likeText, messageRows, pageNumber, parseItemKey, sentFilters, takenMessage, subjectsOf, templatesFor, windowEnd, type CsTemplate, type DueItem } from '@/lib/cs'
import type { Booking, Traveller } from '@/lib/types'
import { dashHref, groupKeyOf, linked, listHref, parseDashView, parseScope, rankGroups } from '@/lib/dashboard'

describe('parseDate (day-first, as typed in the sheets)', () => {
  it.each([
    ['22/10/27', '2027-10-22'], ['30/3/27', '2027-03-30'], ['1/5/2027', '2027-05-01'],
    ['5 May 2027', '2027-05-05'], ['4 APR 2027', '2027-04-04'], ['17June 2026', '2026-06-17'], ['2027-04-17', '2027-04-17'],
  ])('%s', (input, want) => expect(parseDate(input).date).toBe(want))

  it('reads real dates at UTC midnight and Excel serials', () => {
    expect(parseDate(new Date('2026-06-11T00:00:00.000Z')).date).toBe('2026-06-11')
    expect(parseDate(46000).date).toBe('2025-12-09')
  })
  it('uses the default year only when the year is missing', () => {
    expect(parseDate('25 Apr', { defaultYear: 2027 })).toEqual({ date: '2027-04-25', inferredYear: true })
    expect(parseDate('25 Apr').date).toBeNull()
  })
  it('returns unreadable text instead of dropping it', () => {
    expect(parseDate('leaving early Sep')).toEqual({ date: null, text: 'leaving early Sep' })
    expect(parseDate('31/02/27').text).toBe('31/02/27')
    expect(parseDate('POC phrasebook').text).toBe('POC phrasebook')
  })
})

describe('findDateInText (Ops and PI log cells)', () => {
  it.each([
    ['06/11 MN', '2026-11-06'], ['14JUL | NB Add on', '2026-07-14'], ['05 June | JR', '2026-06-05'],
    ['NB 01 JUN 26', '2026-06-01'], ['28/10,5/11 LA', '2026-10-28'],
  ])('%s', (input, want) => expect(findDateInText(input, 2026)).toBe(want))
  it('finds nothing in plain text', () => expect(findDateInText('Have requested - pls check', 2026)).toBeNull())
})

describe('date rules (FR-022, FR-093)', () => {
  it('end date before start is refused', () => {
    expect(validateDates({ trip_start_date: '2027-04-09', trip_end_date: '2027-03-31' })).toContain('Trip end is before trip start')
  })
  it('rejects impossible combinations', () => {
    const e = validateDates({ date_booked: '2026-07-10', deposit_paid: '2026-07-01', paid_in_full: '2026-06-01', trip_start_date: '2027-04-01' })
    expect(e).toEqual(expect.arrayContaining(['Deposit paid is before booked', 'Paid in full is before booked', 'Paid in full is before deposit paid']))
    expect(validateDates({ date_booked: '2026-07-10', deposit_paid: '2026-07-12' })).toEqual([])
  })
  it('validateDates skips a pair whose two fields are both locked', () => {
    const b = { trip_start_date: '2027-04-09', trip_end_date: '2027-03-31', date_booked: '2026-07-10', deposit_paid: '2026-07-01' }
    const locked = new Set(['trip_start_date', 'trip_end_date'])
    const e = validateDates(b, (a, z) => locked.has(a) && locked.has(z))
    expect(e.join()).not.toMatch(/Trip end/)
    expect(e.join()).toMatch(/Deposit/)
  })
  it('flags the wrong-year typo seen in the sheets', () => {
    const w = suspiciousDates({ date_booked: '2026-07-13', welcome_letter_sent: '2027-07-13', trip_start_date: '2027-04-10' })
    expect(w).toHaveLength(1)
  })
  it('tripDays counts both ends', () => {
    expect(tripDays('2027-03-31', '2027-04-09')).toBe(10)
    expect(tripDays('2027-03-31', '2027-03-31')).toBe(1) // same day is 1
    expect(tripDays('2027-03-31', null)).toBeNull()
    expect(tripDays(null, '2027-04-09')).toBeNull()
    expect(tripDays('2027-04-09', '2027-03-31')).toBeNull() // end before start
  })
})

describe('numbers', () => {
  it('margins in every format found in the sheets', () => {
    expect(parseMargin(0.45).value).toBe(45)
    expect(parseMargin(45).value).toBe(45)
    expect(parseMargin('37.5%').value).toBe(37.5)
    expect(parseMargin('N/A').value).toBeNull()
    expect(parseMargin('N/A').text).toBeUndefined()
    expect(parseMargin('multiple bookings')).toEqual({ value: null, text: 'multiple bookings' })
    expect(parseMargin(145).text).toBe('145')
  })
  it('money', () => {
    expect(parseMoney('$8,350').value).toBe(8350)
    expect(parseMoney('na').value).toBeNull()
    expect(parseMoney('see email').text).toBe('see email')
    expect(parseMoney(-200).text).toBe('-200')
  })
})

const base = (o: Partial<Booking> = {}): Booking => ({
  id: 'b1', vt_ref: 'A100', extra_vt_refs: [], route_id: 'r1', trip_code: 'ESC1FL_2027.04.17', insightly_url: null, insightly_id: null, source: 'manual', needs_review: false, trip_description: null,
  trip_start_date: '2027-04-17', trip_end_date: null, pax_count: null, status: 'won', sales_agent_id: 'u1', ops_owner_id: null, travel_agent_name: null,
  special_requests: null, client_expectations: null, may_contact: 'unrecorded', destination: 'camino', cs_followup: null,
  date_booked: '2026-07-01', welcome_letter_sent: '2026-07-02', deposit_paid: '2026-07-03', paid_in_full: null,
  pack_mailed: null, app_pdf_sent: null, date_leaving_aus: null, accommodation_requested: null,
  price_pp: 8350, discount_pp: 100, net_price_pp: 8250, margin_before_dis: null, margin_after_dis: null,
  margin_at_confirmation: null, margin_at_booked: null, group_trip_id: null, date_entered_in_group: null,
  same_hotels_as: null, legacy: {}, updated_at: 'x',
  travellers: [{ id: 't1', booking_id: 'b1', first_name: 'Jane', surname: 'Smith', is_lead: true, room_type: null, dietary_medical: null, bike_height: null, position: 0 }],
  checklist_items: CHECKLIST.map((c) => ({ item: c.key, status: defaultStatus(c.kind), note: null, updated_at: 'x', updated_by: null })),
  addons: [], ...o,
})

describe('outstanding items (FR-023, FR-024)', () => {
  it('only counts items as due inside their lead time', () => {
    const far = outstandingItems(base(), '2026-11-22') // 146 days out
    expect(far.find((o) => o.key === 'docs_ready')?.due).toBe(false)
    expect(far.find((o) => o.key === 'paid_in_full')?.due).toBe(false)
    expect(far.find((o) => o.key === 'pack_mailed')?.due).toBe(false)
    const near = outstandingItems(base(), '2027-02-20') // 56 days out
    expect(near.find((o) => o.key === 'docs_ready')?.due).toBe(true)
    expect(near.find((o) => o.key === 'transfers_booked')?.due).toBe(false)
    expect(near.find((o) => o.key === 'paid_in_full')?.due).toBe(true)
  })
  it('uses admin lead times over the defaults (FR-024)', () => {
    const near = outstandingItems(base(), '2027-02-20', { docs_ready: 30, transfers_booked: 90 }) // 56 days out
    expect(near.find((o) => o.key === 'docs_ready')?.due).toBe(false)
    expect(near.find((o) => o.key === 'transfers_booked')?.due).toBe(true)
    expect(near.find((o) => o.key === 'paid_in_full')?.due).toBe(true) // no override: default 90
    expect(outstandingItems(base(), '2026-11-22', { docs_ready: 0 }).find((o) => o.key === 'docs_ready')?.due).toBe(true)
    expect(needsAttention(base(), '2027-02-20', Object.fromEntries(['docs_ready', 'app_created', 'paid_in_full', 'pack_mailed', 'app_pdf_sent', 'hotel_reservation', 'transfers_booked', 'bags_booked'].map((k) => [k, 1])))).toBe(false)
  })
  it('warns when the PAX count and the traveller list differ (FR-I15)', () => {
    const t = base().travellers
    expect(paxWarning(base({ pax_count: null }))).toBeNull()
    expect(paxWarning(base({ pax_count: t.length }))).toBeNull()
    expect(paxWarning(base({ pax_count: t.length + 1 }))).toBe(`Passenger count is ${t.length + 1} but ${t.length} traveller${t.length === 1 ? ' is' : 's are'} listed`)
  })
  it('warns when the date in the trip code differs from the trip start (FR-019)', () => {
    expect(tripCodeDateWarning(base())).toBeNull()
    expect(tripCodeDateWarning(base({ trip_code: 'ESC1FL' }))).toBeNull()
    expect(tripCodeDateWarning(base({ trip_code: null }))).toBeNull()
    expect(tripCodeDateWarning(base({ trip_code: 'ESC1FL_2027.04.18' }))).toMatch(/18\.04\.2027/)
  })
  it('missing VT reference, requested add-ons and CS follow-up are always due', () => {
    const o = outstandingItems(base({ vt_ref: null, cs_followup: 'Call re insurance', addons: [{ id: 'a', name: 'Bike hire', state: 'requested', requested_on: null, confirmed_on: null, note: null }] }), '2026-11-22')
    expect(o.filter((x) => x.due).map((x) => x.label)).toEqual(
      expect.arrayContaining(['Add VT reference', 'Do the CS follow-up', 'Confirm add-on: Bike hire']))
  })
  it('Not applicable and Done are not outstanding', () => {
    const items = base().checklist_items.map((c, i) => ({ ...c, status: i === 0 ? ('done' as const) : ('not_applicable' as const) }))
    expect(outstandingItems(base({ checklist_items: items }), '2027-03-30').map((o) => o.key)).not.toContain('docs_ready')
    expect(outstandingItems(base({ checklist_items: items }), '2027-03-30').map((o) => o.key)).not.toContain('bags_booked')
  })
  it('counts supplier items as outstanding until Complete or Not applicable (FR-028)', () => {
    const at = (status: ChecklistStatus) => outstandingItems(base({ checklist_items: base().checklist_items.map((c) => c.item === 'hotel_reservation' ? { ...c, status } : c) }), '2027-03-30')
      .find((o) => o.key === 'hotel_reservation')
    expect(at('pending_confirmation')?.label).toBe('Confirm hotel reservation')
    expect(at('almost_complete')?.label).toBe('Confirm hotel reservation (almost complete)')
    expect(at('cancelled')?.label).toBe('Confirm hotel reservation (cancelled)')
    expect(at('complete')).toBeUndefined()
    expect(at('not_applicable')).toBeUndefined()
  })
  it('needs attention only for Open or WON, future trips', () => {
    expect(needsAttention(base(), '2027-03-30')).toBe(true)
    expect(needsAttention(base({ status: 'open' }), '2027-03-30')).toBe(true)
    expect(needsAttention(base({ status: 'suspended' }), '2027-03-30')).toBe(false)
    expect(needsAttention(base({ status: 'lost' }), '2027-03-30')).toBe(false)
    expect(needsAttention(base(), '2027-05-01')).toBe(false)
  })
  it('payment state', () => {
    expect(paymentState(base())).toBe('deposit_paid')
    expect(paymentState(base({ paid_in_full: '2026-12-01' }))).toBe('paid_in_full')
    expect(paymentState(base({ deposit_paid: null }))).toBe('awaiting_deposit')
  })
})

describe('list filters (FR-070..FR-072)', () => {
  it('a filter on its own looks across every booking, not only My bookings', () => {
    const count = (sp: Record<string, string | undefined>) => Object.keys(pickFilters(sp)).length
    expect(defaultView('', count({ status: '', view: undefined, page: '2' }))).toBe('mine')
    expect(defaultView('', count({ status: 'open' }))).toBe('all')
    expect(pickFilters({ status: 'open', q: 'ann', month: '2027-04', from: undefined })).toEqual({ status: 'open' })
  })
  const a = base({ id: 'a', vt_ref: 'A36907', trip_start_date: '2027-04-17' })
  const b = base({ id: 'b', vt_ref: null, trip_start_date: '2026-12-05', ops_owner_id: 'ops1', paid_in_full: '2026-09-01', trip_code: 'FRC140_2026.12.05',
    travellers: [{ ...base().travellers[0], id: 't2', first_name: 'Pedro', surname: "O'Brien" }] })
  const ctx = { today: '2026-11-22', userId: 'ops1' }

  it('searches surname, first name, VT reference and trip code, across all travellers', () => {
    expect(filterBookings([a, b], { q: "o'brien" }, ctx).map((x) => x.id)).toEqual(['b'])
    expect(filterBookings([a, b], { q: 'a36907' }, ctx).map((x) => x.id)).toEqual(['a'])
    expect(filterBookings([a, b], { q: 'frc140 pedro' }, ctx).map((x) => x.id)).toEqual(['b'])
  })
  it('fix filters match the Data to fix rows', () => {
    const r = base({ id: 'r', needs_review: true, ops_owner_id: 'o' })
    const n = base({ id: 'n', ops_owner_id: null })
    const p = base({ id: 'p', ops_owner_id: 'o', pax_count: 3 }) // base has 1 traveller
    const ids = (fix: string) => filterBookings([r, n, p], { view: 'all', fix }, ctx).map((x) => x.id).sort()
    expect(ids('review')).toEqual(['r'])
    expect(ids('noops')).toEqual(['n'])
    expect(ids('pax')).toEqual(['p'])
    expect(ids('junk')).toEqual(['n', 'p', 'r'])
  })
  it('saved views', () => {
    expect(filterBookings([a, b], { view: 'mine' }, ctx).map((x) => x.id)).toEqual(['b'])
    // My bookings starts at today: a departed trip is folded away unless asked for.
    const gone = base({ id: 'g', ops_owner_id: 'ops1', trip_start_date: '2026-10-01' })
    expect(filterBookings([a, b, gone], { view: 'mine' }, ctx).map((x) => x.id)).toEqual(['b'])
    expect(filterBookings([a, b, gone], { view: 'mine', past: '1' }, ctx).map((x) => x.id)).toEqual(['g', 'b'])
    expect(filterBookings([a, b, gone], { view: 'all' }, ctx).map((x) => x.id)).toContain('g')
    expect(filterBookings([a, b], { view: 'next30' }, ctx).map((x) => x.id)).toEqual(['b'])
    expect(filterBookings([a, b], { view: 'awaiting' }, ctx).map((x) => x.id)).toEqual(['a'])
  })
  it('shows Open and WON by default, hides LOST, Abandoned and Suspended, and sorts by trip start', () => {
    const c = base({ id: 'c', status: 'lost' })
    const o = base({ id: 'o', status: 'open', trip_start_date: '2028-01-01' })
    expect(filterBookings([a, b, c, o], {}, ctx).map((x) => x.id)).toEqual(['b', 'a', 'o'])
    expect(filterBookings([a, b, c, o], { status: 'lost' }, ctx).map((x) => x.id)).toEqual(['c'])
    expect(filterBookings([a, b, c], { status: 'any' }, ctx)).toHaveLength(3)
  })
  it('filters by outstanding checklist item', () => {
    const done = base({ id: 'd', checklist_items: base().checklist_items.map((c) => ({ ...c, status: c.status === 'not_done' ? ('done' as const) : ('complete' as const) })) })
    expect(filterBookings([a, done], { checklist: 'transfers_booked' }, ctx).map((x) => x.id)).toEqual(['a'])
  })
})

describe('filter form with blank fields', () => {
  it('treats the blank Status option as Open and WON and ignores other blank fields', () => {
    const rows = [base({ id: 'x' }), base({ id: 'y', status: 'lost' })]
    const blanks = { q: '', route: '', status: '', sales: '', ops: '', payment: '', checklist: '', from: '', to: '' }
    expect(filterBookings(rows, blanks, { today: '2026-11-23', userId: 'u' }).map((b) => b.id)).toEqual(['x'])
    expect(filterBookings(rows, { ...blanks, status: 'any' }, { today: '2026-11-23', userId: 'u' })).toHaveLength(2)
  })
})

describe('insightly link', () => {
  const ok = (u: string) => bookingSchema.shape.insightly_url.safeParse(u).success
  it('accepts only https insightly.com addresses', () => {
    expect(ok('https://crm.na1.insightly.com/details/Email/271362181')).toBe(true)
    expect(ok('javascript:alert(1)')).toBe(false)
    expect(ok('http://crm.na1.insightly.com/x')).toBe(false)
    expect(ok('https://insightly.com.evil.com/x')).toBe(false)
  })
})

describe('Insightly intake mapping', () => {
  const routes = [
    { id: 'r-fr', name: 'Camino Francés', code_prefix: 'ESC, FRC' },
    { id: 'r-pt', name: 'Camino Portugués', code_prefix: 'POC' },
  ]
  const users = [
    { id: 'u-admin', email: 'boss@rawtravel.com', role: 'admin', active: true },
    { id: 'u-sales', email: 'sam@rawtravel.com', role: 'sales_agent', active: true },
  ]
  const opp = {
    OPPORTUNITY_ID: 1001, OPPORTUNITY_NAME: 'ESC1SL / 2027.09.02 / Ann Lee [Lee Family] / Camino Frances - Sarria to Santiago (8 days) / ESC1SL_2027.09.02',
    OPPORTUNITY_FIELD_23: 'ESC1SL', OPPORTUNITY_FIELD_3: '2027-09-02T00:00:00Z', BID_AMOUNT: 2400, PAX_Count__c: 2,
    DATE_CREATED_UTC: '2026-11-23T04:53:47.06Z', Room_Type__c: 'Double;Twin', OPPORTUNITY_DETAILS: 'Lee Family',
  }
  const NOW = new Date('2026-11-27T00:00:00Z')
  it('maps a Camino opportunity to a booking with one lead traveller', () => {
    const m = mapOpportunity(opp, { first_name: 'Ann', last_name: 'Lee' }, 'sam@rawtravel.com', routes, users, NOW)
    if ('skip' in m) throw new Error(m.skip)
    expect(m.booking).toMatchObject({ status: 'open', pax_count: 2, route_id: 'r-fr', trip_code: 'ESC1SL_2027.09.02', trip_start_date: '2027-09-02', sales_agent_id: 'u-sales', price_pp: 1200, insightly_id: 1001, source: 'insightly', needs_review: true, trip_description: 'Lee Family', opportunity_name: opp.OPPORTUNITY_NAME })
    expect(m.booking.insightly_url).toMatch(/\/details\/Opportunity\/1001$/)
    expect(m.traveller).toMatchObject({ first_name: 'Ann', surname: 'Lee', is_lead: true, room_type: 'double_twin' })
    expect(m.note).toMatch(/confirm it/)
  })
  it('leaves the sales agent blank when the User Responsible is not an app user, takes the lead name from the title, and says so', () => {
    const m = mapOpportunity({ ...opp, RESPONSIBLE_USER_ID: 99 }, null, 'stranger@example.com', routes, users, NOW)
    if ('skip' in m) throw new Error(m.skip)
    expect(m.booking.sales_agent_id).toBeNull()
    expect(m.traveller).toMatchObject({ first_name: 'Ann', surname: 'Lee' })
    expect(m.note).toMatch(/not an app user, so the sales agent is blank/)
    expect(m.note).toMatch(/opportunity title/)
  })
  it('leaves the sales agent blank when Insightly has no User Responsible (the record owner is not used)', () => {
    const m = mapOpportunity({ ...opp, RESPONSIBLE_USER_ID: null, OWNER_USER_ID: 5 }, null, null, routes, users, NOW)
    if ('skip' in m) throw new Error(m.skip)
    expect(m.booking.sales_agent_id).toBeNull()
    expect(m.note).toMatch(/no User Responsible in Insightly/)
  })
  it('skips trips outside the configured routes and opportunities with no start date', () => {
    expect('skip' in mapOpportunity({ ...opp, OPPORTUNITY_FIELD_23: 'SLO108' }, null, null, routes, users, NOW)).toBe(true)
    expect('skip' in mapOpportunity({ ...opp, OPPORTUNITY_FIELD_3: null }, null, null, routes, users, NOW)).toBe(true)
  })
  it('skips every walk starting before 2027, Open or WON, however new', () => {
    for (const state of ['OPEN', 'WON']) {
      const m = mapOpportunity({ ...opp, OPPORTUNITY_STATE: state, OPPORTUNITY_FIELD_3: '2026-12-31', DATE_CREATED_UTC: '2026-11-29T00:00:00Z' }, null, null, routes, users, NOW)
      expect(m).toEqual({ skip: 'Walk starts 2026-12-31, before 2027' })
    }
  })
  it('accepts Open and WON walks in 2027 or later, however old the opportunity', () => {
    for (const d of ['2027-01-01', '2027-09-30', '2028-04-10']) {
      for (const state of ['OPEN', 'WON']) {
        const m = mapOpportunity({ ...opp, OPPORTUNITY_STATE: state, OPPORTUNITY_FIELD_3: d, DATE_CREATED_UTC: '2025-06-01T00:00:00Z' }, null, null, routes, users, NOW)
        if ('skip' in m) throw new Error(m.skip)
        expect(m.booking.status).toBe(state.toLowerCase())
      }
    }
  })
  it('does not guess a start date from the opportunity name', () => {
    expect(beforeFirstWalk(startDateOf({ ...opp, OPPORTUNITY_FIELD_3: null, OPPORTUNITY_NAME: 'ESC1SL / 2026.05.02 / x' }))).toBeNull()
    expect(mapOpportunity({ ...opp, OPPORTUNITY_FIELD_3: null }, null, null, routes, users, NOW)).toEqual({ skip: 'No trip start date on the opportunity' })
  })
  it('takes the status from the Insightly state and skips closed opportunities', () => {
    const won = mapOpportunity({ ...opp, OPPORTUNITY_STATE: 'WON' }, null, null, routes, users, NOW)
    if ('skip' in won) throw new Error(won.skip)
    expect(won.booking.status).toBe('won')
    expect(won.note).toMatch(/deposit date/)
    for (const s of ['LOST', 'ABANDONED', 'SUSPENDED']) expect(mapOpportunity({ ...opp, OPPORTUNITY_STATE: s }, null, null, routes, users, NOW)).toEqual({ skip: `Opportunity is ${s}` })
  })
  it('uses the route part of the name as description when Insightly Description is blank', () => {
    const m = mapOpportunity({ ...opp, OPPORTUNITY_DETAILS: '' }, null, null, routes, users, NOW)
    if ('skip' in m) throw new Error(m.skip)
    expect(m.booking.trip_description).toBe('Camino Frances - Sarria to Santiago (8 days)')
  })
  it('reads custom fields from the REST list shape', () => {
    expect(flattenOpportunity({ OPPORTUNITY_ID: 5, CUSTOMFIELDS: [{ FIELD_NAME: 'OPPORTUNITY_FIELD_23', FIELD_VALUE: 'POC1' }] }).OPPORTUNITY_FIELD_23).toBe('POC1')
  })
  it('matches several prefixes per route, longest first', () => {
    expect(matchRoute('frc140_2027.04.14', routes)?.id).toBe('r-fr')
    expect(matchRoute('XYZ', routes)).toBeUndefined()
  })
})

import { effectiveStatus, isoDate, sortTasks } from '@/lib/issues'
describe('tasks', () => {
  it('shows OD automatically for undone tasks past due', () => {
    expect(effectiveStatus({ status: 'og', due_date: '2026-11-23' }, '2026-11-24')).toBe('od')
    expect(effectiveStatus({ status: 'problem', due_date: '2026-11-23' }, '2026-11-24')).toBe('od')
    expect(effectiveStatus({ status: 'done', due_date: '2026-11-23' }, '2026-11-24')).toBe('done')
    expect(effectiveStatus({ status: 'og', due_date: '2026-11-24' }, '2026-11-24')).toBe('og')
  })
  it('sorts overdue first, then priority, then date, done last', () => {
    const rows = [
      { id: 'd', status: 'done' as const, due_date: '2026-11-01', priority: 1 },
      { id: 'b', status: 'og' as const, due_date: '2026-12-01', priority: 1 },
      { id: 'a', status: 'og' as const, due_date: '2026-11-10', priority: 4 },
      { id: 'c', status: 'og' as const, due_date: '2026-11-30', priority: 2 },
    ]
    expect(sortTasks(rows, '2026-11-24').map((r) => r.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('validates dates', () => { expect(isoDate('2027-02-30x')).toBeNull(); expect(isoDate('2027-05-01')).toBe('2027-05-01') })
})

import { sessionState } from '@/lib/session-timeout'
describe('session limits', () => {
  const MIN = 60_000, H = 3_600_000, now = 1_000_000_000_000
  const s = (lastSeenAgo: number | null, signedAgo: number | null) =>
    sessionState({ now, lastSeen: lastSeenAgo === null ? null : now - lastSeenAgo, signedAt: signedAgo === null ? null : now - signedAgo, idleMs: 30 * MIN, maxMs: 10 * H })
  it('stays signed in while active', () => expect(s(5 * MIN, 2 * H)).toBe('ok'))
  it('signs out after the idle limit', () => expect(s(31 * MIN, 2 * H)).toBe('idle'))
  it('signs out at the absolute limit even when active', () => expect(s(1 * MIN, 10 * H + MIN)).toBe('max'))
  it('treats a fresh sign-in as activity even with an old cookie', () => expect(s(5 * H, 1 * MIN)).toBe('ok'))
  it('starts the idle clock at sign-in when there is no cookie yet', () => { expect(s(null, 5 * MIN)).toBe('ok'); expect(s(null, 40 * MIN)).toBe('idle') })
})

import { findOpportunityId } from '@/lib/webhook-id'
describe('findOpportunityId (Insightly webhook payloads)', () => {
  it.each([
    [{ id: 5 }, 5], [{ OPPORTUNITY_ID: 45753872 }, 45753872], [{ RECORD_ID: '7' }, 7],
    [[{ OPPORTUNITY_ID: 9, OPPORTUNITY_NAME: 'x' }], 9],
    [{ OBJECT_NAME: 'Opportunity', NEW_VALUES: { Opportunity_Id: 11 } }, 11],
    [{ opportunityId: 12 }, 12],
  ])('%j -> %s', (b, n) => expect(findOpportunityId(b)).toBe(n))
  it('returns null when there is no id', () => { expect(findOpportunityId({ name: 'a' })).toBeNull(); expect(findOpportunityId(null)).toBeNull() })
})

describe('mapOpportunity trip code fallback', () => {
  it('uses the first part of the name when the trip-code field is empty', () => {
    const routes = [{ id: 'r1', name: 'Camino Francés', code_prefix: 'ESC', active: true }]
    const m = mapOpportunity({ OPPORTUNITY_ID: 1, OPPORTUNITY_NAME: 'ESC1FL / 2027.03.30 / Test', OPPORTUNITY_FIELD_3: '2027-03-30T00:00:00Z', OPPORTUNITY_FIELD_23: null } as never, { first: 'A', last: 'B', email: null } as never, null, routes as never, [{ id: 'u', email: 'a@rawtravel.com', role: 'admin', active: true }] as never)
    expect('skip' in m).toBe(false)
  })
})

describe('bulk reassign (FR-052)', () => {
  const rows = [
    { id: 'past', status: 'won', trip_start_date: '2026-05-01', sales_agent_id: 'u1', ops_owner_id: null },
    { id: 'later', status: 'open', trip_start_date: '2027-06-01', sales_agent_id: 'u1', ops_owner_id: 'o1' },
    { id: 'soon', status: 'won', trip_start_date: '2027-01-10', sales_agent_id: 'u1', ops_owner_id: null },
    { id: 'lost', status: 'lost', trip_start_date: '2027-02-01', sales_agent_id: 'u1', ops_owner_id: null },
    { id: 'other', status: 'won', trip_start_date: '2027-03-01', sales_agent_id: 'u2', ops_owner_id: null },
  ]
  const ids = (r: { id: string }[]) => r.map((x) => x.id)
  it('picks the person\'s upcoming Open and WON bookings by default, soonest first', () => {
    expect(ids(reassignCandidates(rows, 'sales_agent_id', 'u1', 'upcoming', '2026-11-27'))).toEqual(['soon', 'later'])
  })
  it('widens to every current booking, or every booking', () => {
    expect(ids(reassignCandidates(rows, 'sales_agent_id', 'u1', 'current', '2026-11-27'))).toEqual(['past', 'soon', 'later'])
    expect(ids(reassignCandidates(rows, 'sales_agent_id', 'u1', 'all', '2026-11-27'))).toEqual(['past', 'soon', 'lost', 'later'])
  })
  it('finds bookings with no Ops owner yet', () => {
    expect(ids(reassignCandidates(rows, 'ops_owner_id', null, 'upcoming', '2026-11-27'))).toEqual(['soon', 'other'])
  })
})

describe('refused sign-in log (FR-101)', () => {
  it('tells a refused outside account apart from other provider errors', () => {
    expect(classifyProviderError('Database error saving new user')).toBe('not_allowed_domain')
    expect(classifyProviderError('access_denied')).toBe('provider_error')
    expect(classifyProviderError(null)).toBe('provider_error')
  })
  it('stores a short, tidy record and drops empty fields', () => {
    expect(refusalDetail('not_company_or_added', { method: 'google', email: ' Sam@RawTravel.com ', ip: '1.2.3.4, 10.0.0.1', message: 'x'.repeat(300) }))
      .toEqual({ reason: 'not_company_or_added', method: 'google', email: 'sam@rawtravel.com', ip: '1.2.3.4', message: 'x'.repeat(200) })
    expect(refusalDetail('provider_error', { method: 'google' })).toEqual({ reason: 'provider_error', method: 'google' })
  })
})

import { allRoutesLabel, destinationLabel, DESTINATIONS, parseListDest } from '@/lib/destination'
describe('destinations', () => {
  it('lists every destination, Italy and Japan included, all open', () => {
    expect(DESTINATIONS.map((d) => d.id)).toEqual(['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'])
  })
  it('keeps the Camino wording for the bulletin "all routes" label', () => {
    expect(allRoutesLabel('camino')).toBe('All Camino routes')
    expect(allRoutesLabel('jp')).toBe('All Japan routes')
    expect(allRoutesLabel('alps')).toBe('All ALPS routes')
  })
  it('names a stored destination id, leaving unknown values as they are', () => {
    expect(destinationLabel('it')).toBe('Italy')
    expect(destinationLabel('camino')).toBe('Camino Route')
    expect(destinationLabel('mars')).toBe('mars')
  })
})

describe('Insightly sync: owned fields (spec 004)', () => {
  const users = [{ id: 'u-sales', email: 'sam@rawtravel.com', role: 'sales_agent', active: true }]
  const f = {
    OPPORTUNITY_ID: 7, OPPORTUNITY_STATE: 'WON', OPPORTUNITY_NAME: 'ESC1SL / 2027.09.02 / Ann Lee / Sarria (8 days) / ESC1SL_2027.09.02',
    OPPORTUNITY_FIELD_23: 'ESC1SL', OPPORTUNITY_FIELD_3: '2027-09-02', PAX_Count__c: 2,
    OPPORTUNITY_FIELD_34: '$1,000.00', OPPORTUNITY_FIELD_35: '3,000', DiscountAmount__c: 150, ACTUAL_CLOSE_DATE: '2026-11-20',
    OPPORTUNITY_FIELD_25: '2026-11-18', DATE_CREATED_UTC: '2026-11-10T01:00:00Z', OPPORTUNITY_FIELD_11: '2027-08-28',
    OPPORTUNITY_FIELD_15: 'Jo Agent', Special_Requests__c: 'Quiet rooms', Customer_Expectations__c: '', VT_reference__c: 'VT9',
    Room_Type__c: 'Single', OPPORTUNITY_FIELD_33: '170 cm',
  }
  const x = { flat: f, contact: { first_name: 'Ann', last_name: 'Lee', dietary_medical: 'Dietary: Vegan' }, ownerEmail: 'sam@rawtravel.com', agency: null }
  it('maps the mapping table and leaves blanks out', () => {
    const o = ownedFields(x, users)
    expect(o.booking).toEqual({
      status: 'won', trip_start_date: '2027-09-02', trip_code: 'ESC1SL_2027.09.02', vt_ref: 'VT9', opportunity_name: f.OPPORTUNITY_NAME,
      date_booked: '2026-11-18', deposit_paid: '2026-11-20', price_pp: 2000, discount_pp: 150, pax_count: 2, date_leaving_aus: '2027-08-28',
      travel_agent_name: 'Jo Agent', special_requests: 'Quiet rooms', sales_agent_id: 'u-sales',
    })
    expect(o.lead).toEqual({ first_name: 'Ann', surname: 'Lee', dietary_medical: 'Dietary: Vegan', room_type: 'single', bike_height: '170 cm' })
    expect(o.checks).toEqual([])
  })
  it('prefers the Travel Agency name, falls back to Opportunity Created, and skips an unknown sales agent', () => {
    const o = ownedFields({ ...x, agency: 'Flight Centre', ownerEmail: 'x@example.com', flat: { ...f, OPPORTUNITY_FIELD_25: null } }, users)
    expect(o.booking).toMatchObject({ travel_agent_name: 'Flight Centre', date_booked: '2026-11-10' })
    expect(o.booking).not.toHaveProperty('sales_agent_id')
  })
  it('does not divide the discount, and flags unreadable amounts and a name date that differs', () => {
    expect(pricePerPerson({ ...f, OPPORTUNITY_FIELD_35: 'TBC' })).toMatchObject({ value: null, check: expect.stringMatching(/not a number/) })
    const o = ownedFields({ ...x, flat: { ...f, OPPORTUNITY_FIELD_3: '2027-09-05' } }, users)
    expect(o.booking.discount_pp).toBe(150)
    expect(o.checks.join()).toMatch(/2027-09-02.*differs.*2027-09-05/)
  })
  it('only sets the deposit date for WON', () => {
    expect(ownedFields({ ...x, flat: { ...f, OPPORTUNITY_STATE: 'OPEN' } }, users).booking).not.toHaveProperty('deposit_paid')
  })
  it('maps the Return / End date', () => {
    const o = ownedFields({ ...x, flat: { ...f, OPPORTUNITY_FIELD_24: '2027-09-11T00:00:00Z' } }, users)
    expect(o.booking.trip_end_date).toBe('2027-09-11')
    expect(INSIGHTLY_BOOKING_FIELDS).toContain('trip_end_date')
  })
  it('blank end date is left out', () => {
    expect('trip_end_date' in ownedFields({ ...x, flat: { ...f, OPPORTUNITY_FIELD_24: null } }, users).booking).toBe(false)
  })
  it('end before start is flagged, not copied', () => {
    const o = ownedFields({ ...x, flat: { ...f, OPPORTUNITY_FIELD_24: '2027-08-30' } }, users)
    expect('trip_end_date' in o.booking).toBe(false)
    expect(o.checks).toContain('the Insightly end date (2027-08-30) is before the trip start date (2027-09-02); not copied')
  })
  it('formats dietary and medical details from the contact, one line each', () => {
    expect(formatHealth({ CONTACT_FIELD_12: 'Vegetarian', CONTACT_FIELD_43: 'no mushrooms', CONTACT_FIELD_31: 'Yes', CONTACT_FIELD_40: 'penicillin', CONTACT_FIELD_32: 'Yes', CONTACT_FIELD_33: 'No' }))
      .toBe('Dietary: Vegetarian, no mushrooms\nAllergies: penicillin\nRegular medication: Yes (no details given)')
    expect(formatHealth({ CONTACT_FIELD_12: 'No', CONTACT_FIELD_31: '' })).toBeNull()
  })
  it('flags route changes, VT clashes and WON back to Open, and keeps an existing deposit date', () => {
    const routes = [{ id: 'r-fr', name: 'Camino Francés', code_prefix: 'ESC' }, { id: 'r-pt', name: 'Camino Portugués', code_prefix: 'POC' }]
    const o = ownedFields({ ...x, flat: { ...f, OPPORTUNITY_STATE: 'OPEN', OPPORTUNITY_FIELD_23: 'POC1' } }, users)
    const u = updateChecks({ ...f, OPPORTUNITY_FIELD_23: 'POC1' }, o, { status: 'won', deposit_paid: '2026-11-01', route_id: 'r-fr', vt_ref: 'VT1', trip_start_date: '2027-09-02', trip_end_date: null }, routes, true)
    expect(u.booking).not.toHaveProperty('vt_ref')
    expect(u.booking).not.toHaveProperty('route_id')
    expect(u.checks.join(' | ')).toMatch(/belongs to Camino Portugués.*already on another booking.*WON back to Open/)
    const w = updateChecks(f, ownedFields(x, users), { status: 'won', deposit_paid: '2026-11-01', route_id: 'r-fr', vt_ref: 'VT9', trip_start_date: '2027-09-02', trip_end_date: null }, routes, false)
    expect(w.booking).not.toHaveProperty('deposit_paid')
  })
  const cur = { status: 'open', deposit_paid: null, route_id: 'r-fr', vt_ref: 'VT9', trip_start_date: '2027-09-02', trip_end_date: null }
  it('updateChecks drops an Insightly end date before the tracker start', () => {
    const g = { ...f, OPPORTUNITY_FIELD_3: null, OPPORTUNITY_FIELD_24: '2027-08-30' }
    const u = updateChecks(g, ownedFields({ ...x, flat: g }, users), cur, [], false)
    expect(u.booking).not.toHaveProperty('trip_end_date')
    expect(u.checks.filter(c => /end date/.test(c))).toEqual(['the Insightly end date (2027-08-30) is before the trip start date (2027-09-02); not copied'])
  })
  it('updateChecks flags when the new start passes the stored end', () => {
    const g = { ...f, OPPORTUNITY_FIELD_3: '2027-09-20' }
    const u = updateChecks(g, ownedFields({ ...x, flat: g }, users), { ...cur, trip_end_date: '2027-09-11' }, [], false)
    expect(u.checks).toContain('the trip end date (2027-09-11) is now before the new start date (2027-09-20); please check')
    const ok = updateChecks(f, ownedFields(x, users), { ...cur, trip_end_date: '2027-09-11' }, [], false)
    expect(ok.checks.join()).not.toMatch(/end date/)
  })
  it('updateChecks uses the tracker start when Insightly did not change it', () => {
    // An admin moved the start to 5 Sep; Insightly still says 2 Sep (already received), so the RPC keeps 5 Sep.
    const g = { ...f, OPPORTUNITY_FIELD_24: '2027-09-03' }
    const u = updateChecks(g, ownedFields({ ...x, flat: g }, users), { ...cur, trip_start_date: '2027-09-05', insightly_values: { trip_start_date: '2027-09-02' } }, [], false)
    expect(u.booking).not.toHaveProperty('trip_end_date')
    expect(u.checks).toContain(endBeforeStart('2027-09-03', '2027-09-05'))
  })
})

describe('History in plain sentences (spec 005 FR-014)', () => {
  const row = (x: Partial<HistRow>): HistRow => ({ id: 1, table_name: 'bookings', action: 'update', field: null, old_value: null, new_value: null, changed_by: null, changed_at: '2026-11-28T00:00:00Z', ...x })
  const names = (id: string) => (id === '11111111-1111-1111-1111-111111111111' ? 'Sam' : undefined)
  it('describes a booking field change with labels, dates and names', () => {
    expect(historyText(row({ field: 'trip_start_date', old_value: '2027-03-03', new_value: '2027-03-05' }), names)).toBe('Changed Trip start date from 3 Mar 2027 to 5 Mar 2027')
    expect(historyText(row({ field: 'status', old_value: 'open', new_value: 'won' }), names)).toBe('Changed Status from Open to WON')
    expect(historyText(row({ field: 'ops_owner_id', old_value: null, new_value: '11111111-1111-1111-1111-111111111111' }), names)).toBe('Changed Ops owner from blank to Sam')
  })
  it('describes travellers, checklist and notes', () => {
    expect(historyText(row({ table_name: 'travellers', action: 'INSERT', new_value: '{"first_name":"Ana","surname":"Lee"}' }), names)).toBe('Added traveller Ana Lee')
    expect(historyText(row({ table_name: 'checklist_items', row_id: 'b1/bags_booked', field: 'status', old_value: 'pending_confirmation', new_value: 'complete' }), names)).toBe('Bags: Pending confirmation to Complete')
    expect(historyText(row({ table_name: 'notes', action: 'insert' }), names)).toBe('Added a note')
  })
})

describe('Passengers who booked together (groupKey)', () => {
  const o = (name: string, start = '2027-09-04T00:00:00Z') => ({ OPPORTUNITY_NAME: name, OPPORTUNITY_FIELD_23: 'POCP08', OPPORTUNITY_FIELD_3: start })
  it('matches opportunities of the same trip, date and group name', () => {
    const a = groupKey(o('POCP08 / 2027.09.04 / Andrew Moore [Andrew and Tracy] / Porto to Baiona / POCP08_2027.09.04'))
    expect(a).toBe('pocp08_2027.09.04|andrew and tracy')
    expect(groupKey(o('POCP08 / 2027.09.04 / Tracy Green [Andrew  and Tracy] / Porto to Baiona'))).toBe(a)
    expect(groupKey(o('POCP08 / 2027.09.11 / Andrew Moore [Andrew and Tracy] / x', '2027-09-11T00:00:00Z'))).not.toBe(a)
  })
  it('has no group without a group name', () => {
    expect(groupKey(o('ESC1WG / 2027.04.20 / Nada Johnson [] / The Full Camino'))).toBeNull()
    expect(groupKey(o('ESC1WG / 2027.04.20 / Nada Johnson / The Full Camino'))).toBeNull()
  })
  it('with an empty group name, the same trip, date and surname is one group (owner, 29 Nov)', () => {
    const a = groupKey(o('ESI1SL / 2027.04.30 / Yvonne Goes [] / Camino Ingles', '2027-04-30T00:00:00Z'), 'Goes')
    expect(a).toBe('pocp08_2027.04.30|surname goes')
    expect(groupKey(o('ESI1SL / 2027.04.30 / Johannes Goes [] / Camino Ingles', '2027-04-30T00:00:00Z'), ' goes ')).toBe(a)
    expect(groupKey(o('ESI1SL / 2027.04.30 / Mary Smith [] / Camino Ingles', '2027-04-30T00:00:00Z'), 'Smith')).not.toBe(a)
    // A named group still wins over the surname.
    expect(groupKey(o('POCP08 / 2027.09.04 / Tracy Green [Andrew and Tracy] / x'), 'Green')).toBe('pocp08_2027.09.04|andrew and tracy')
  })
})

describe('Dry run lists only real changes (realChanges)', () => {
  it('ignores values that are already the same, unchanged in Insightly, blank, or a filled deposit date', () => {
    const cur = { price_pp: 2820, trip_start_date: '2027-09-04', special_requests: 'Admin edit', deposit_paid: '2026-11-01', status: 'open' }
    const seen = { special_requests: 'From Insightly' }
    expect(realChanges({ price_pp: 2820, trip_start_date: '2027-09-04', special_requests: 'From Insightly', deposit_paid: '2026-11-20', travel_agent_name: null }, cur, seen)).toEqual([])
    expect(realChanges({ price_pp: 2900, status: 'won', special_requests: 'Changed in Insightly' }, cur, seen)).toEqual(['price_pp', 'status', 'special_requests'])
  })
})

describe('backfillCandidates', () => {
  const routes = [
    { id: 'c', name: 'Camino Frances', code_prefix: 'ESC', active: true, destination: 'camino' },
    { id: 'm', name: 'Madeira Island (Portugal)', code_prefix: 'POM', active: true, destination: 'camino' },
    { id: 'j', name: 'Japan', code_prefix: 'JP', active: true, destination: 'jp' },
  ]
  const opp = (id: number, code: string, state = 'WON', start = '2027-04-13T00:00:00Z') =>
    ({ OPPORTUNITY_ID: id, OPPORTUNITY_STATE: state, CUSTOMFIELDS: [{ FIELD_NAME: 'OPPORTUNITY_FIELD_23', FIELD_VALUE: code }, { FIELD_NAME: 'OPPORTUNITY_FIELD_3', FIELD_VALUE: start }] })
  it('takes new-destination and Madeira opportunities that would make a booking, never Camino or linked ones', () => {
    const page = [opp(1, 'JPK1KK'), opp(2, 'ESC1TM'), opp(3, 'POM107'), opp(4, 'JPN1W7', 'LOST'), opp(5, 'JPN1W7', 'OPEN', '2026-05-01T00:00:00Z'), opp(6, 'UKW113'), opp(7, 'JPS3NS')]
    expect(backfillCandidates(page, routes, new Set([7]))).toEqual([{ id: 1, destination: 'jp' }, { id: 3, destination: 'camino' }])
  })
})

describe('legacyLinkAllowed', () => {
  const routes = [
    { id: 'pc', name: 'Camino Portugués', code_prefix: 'POC', active: true, destination: 'camino' },
    { id: 'uk', name: 'United Kingdom', code_prefix: 'UK', active: true, destination: 'uk' },
  ]
  const f = (code: string) => ({ OPPORTUNITY_FIELD_23: code })
  it('never links an opportunity to an old-sheet booking of another destination by VT reference', () => {
    expect(legacyLinkAllowed(f('UKC2EG'), 'pc', routes)).toBe(false)
  })
  it('keeps the Camino link, and links when the trip code has no route (as before)', () => {
    expect(legacyLinkAllowed(f('POC118'), 'pc', routes)).toBe(true)
    expect(legacyLinkAllowed(f('ZZZ999'), 'pc', routes)).toBe(true)
  })
})

describe('sameDestination', () => {
  const routes = [
    { id: 'pc', name: 'Camino Portugués', code_prefix: 'POC', active: true, destination: 'camino' },
    { id: 'nz', name: 'New Zealand', code_prefix: 'NZ', active: true, destination: 'nz' },
  ]
  const f = (code: string) => ({ OPPORTUNITY_FIELD_23: code })
  it('lets a passenger join a booking by VT reference or parent only in the same destination, never without a route', () => {
    expect(sameDestination(f('NZS1AQ'), 'nz', routes)).toBe(true)
    expect(sameDestination(f('NZS1AQ'), 'pc', routes)).toBe(false)
    expect(sameDestination(f('ZZZ999'), 'pc', routes)).toBe(false)
  })
})

describe('activityGroups', () => {
  it('puts each result in all plus its own filter', () => {
    expect(activityGroups('created')).toEqual(['all', 'new'])
    expect(activityGroups('added_traveller')).toEqual(['all', 'new'])
    expect(activityGroups('unchanged')).toEqual(['all', 'updates'])
    expect(activityGroups('would_update')).toEqual(['all', 'updates'])
    expect(activityGroups('skipped')).toEqual(['all', 'skipped'])
    expect(activityGroups('failed')).toEqual(['all', 'failed'])
    expect(activityGroups('dry_run')).toEqual(['all'])
  })
})

describe('server actions and the 30 s page reuse', () => {
  // Pages are reused for 30 s (next.config.ts staleTimes); only revalidatePath clears them after a save, a redirect does not.
  it('every exported action clears cached pages, directly or through a helper', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs')
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`])
    const READ_ONLY = new Set(['scanPage', 'importBatch']) // reads only, or the caller runs router.refresh()
    const offenders: string[] = []
    for (const f of walk('src/app/(app)').filter((p) => p.endsWith('actions.ts'))) {
      const src = readFileSync(f, 'utf8')
      if (!src.startsWith("'use server'")) continue
      const chunks = src.split(/\n(?=(?:export )?(?:async )?function |const \w+ = )/)
      const helpers = chunks.filter((c) => !c.startsWith('export') && c.includes('revalidatePath(')).map((c) => c.match(/(?:function|const) (\w+)/)?.[1]).filter(Boolean) as string[]
      for (const c of chunks.filter((c) => c.startsWith('export async function'))) {
        const name = c.match(/function (\w+)/)![1]
        if (!READ_ONLY.has(name) && !c.includes('revalidatePath(') && !helpers.some((h) => c.includes(`${h}(`))) offenders.push(`${f}: ${name}`)
      }
    }
    expect(offenders).toEqual([])
  })
})

describe('end date backfill', () => {
  const fx = (v: unknown) => ({ flat: { OPPORTUNITY_FIELD_24: v, OPPORTUNITY_FIELD_3: '2027-03-31' }, contact: null, ownerEmail: null, agency: null })
  it('endDateFor', () => {
    expect(endDateFor(fx('2027-04-09T00:00:00Z'), '2027-03-31')).toEqual({ end: '2027-04-09', check: null })
    expect(endDateFor(fx(null), '2027-03-31')).toEqual({ end: null, check: null })
    expect(endDateFor(fx('2027-03-01'), '2027-03-31').end).toBeNull()
    expect(endDateFor(fx('2027-03-01'), '2027-03-31').check).toMatch(/before the trip start date/)
  })
  it("uses lead traveller's opportunity when booking has none", () => {
    expect(pickOpportunity({ insightly_id: 5, travellers: [{ is_lead: true, insightly_id: 9 }] })).toEqual({ id: 5, via: 'booking' })
    expect(pickOpportunity({ insightly_id: null, travellers: [{ is_lead: false, insightly_id: 3 }, { is_lead: true, insightly_id: 9 }] })).toEqual({ id: 9, via: 'traveller' })
    expect(pickOpportunity({ insightly_id: null, travellers: [] })).toBeNull()
  })
  it('backfillRow dry run writes nothing', async () => {
    const rpc = vi.fn(), from = vi.fn()
    const r = await backfillRow({ rpc, from } as never, { booking_id: 'b', opportunity_id: 1, trip_start_date: '2027-03-31', via: 'booking' }, true, async () => fx('2027-04-09') as never)
    expect(r).toBe('would_fill')
    expect(rpc).not.toHaveBeenCalled(); expect(from).not.toHaveBeenCalled()
  })
  const mockSb = (existing: boolean) => {
    const insert = vi.fn(async () => ({ error: null })), rpc = vi.fn()
    const chain: Record<string, unknown> = {}
    Object.assign(chain, { select: () => chain, eq: () => chain, update: () => chain, insert, limit: async () => ({ data: existing ? [{ id: 'n' }] : [] }) })
    return { sb: { from: () => chain, rpc } as never, insert, rpc }
  }
  const row = { booking_id: 'b', opportunity_id: 1, trip_start_date: '2027-03-31', via: 'booking' as const }
  it('backfillRow flags an end before start once', async () => {
    const fresh = mockSb(false)
    expect(await backfillRow(fresh.sb, row, false, async () => fx('2027-03-01') as never)).toBe('before_start')
    expect(fresh.insert).toHaveBeenCalledWith(expect.objectContaining({ booking_id: 'b', body: expect.stringMatching(/^From Insightly, please check: the Insightly end date \(2027-03-01\)/) }))
    expect(fresh.rpc).not.toHaveBeenCalled()
    const again = mockSb(true)
    expect(await backfillRow(again.sb, row, false, async () => fx('2027-03-01') as never)).toBe('before_start')
    expect(again.insert).not.toHaveBeenCalled()
    expect(again.rpc).not.toHaveBeenCalled()
  })
  it("backfillRow skips a lead traveller's opportunity with another start date", async () => {
    const m = mockSb(false)
    const other = { ...fx('2027-04-09'), flat: { OPPORTUNITY_FIELD_24: '2027-04-09', OPPORTUNITY_FIELD_3: '2027-03-30' } }
    expect(await backfillRow(m.sb, { ...row, via: 'traveller' }, false, async () => other as never)).toBe('start_differs')
    expect(m.rpc).not.toHaveBeenCalled(); expect(m.insert).not.toHaveBeenCalled()
    expect(await backfillRow(m.sb, { ...row, via: 'traveller' }, true, async () => fx('2027-04-09') as never)).toBe('would_fill')
  })
})

describe('client map', () => {
  const bk = (o: Partial<Booking>) => ({ status: 'won', destination: 'camino', trip_start_date: '2026-12-01', trip_end_date: '2026-12-12', pax_count: 2, travellers: [], route_id: 'r1', ...o }) as Booking
  const T = '2026-12-09'
  it('only WON bookings are counted', () => {
    expect(mapBookings([bk({}), bk({ status: 'open' })], 'won', T)).toHaveLength(1)
  })
  it('All Clients leaves out finished trips and keeps future ones', () => {
    const rows = mapBookings([bk({ trip_end_date: '2026-12-08' }), bk({ trip_start_date: '2027-03-01', trip_end_date: '2027-03-10' })], 'won', T)
    expect(rows.map((b) => b.trip_start_date)).toEqual(['2027-03-01'])
  })
  it('All Clients keeps a no-end trip until its start passes', () => {
    expect(mapBookings([bk({ trip_start_date: T, trip_end_date: null })], 'won', T)).toHaveLength(1)
    expect(mapBookings([bk({ trip_start_date: '2026-12-08', trip_end_date: null })], 'won', T)).toHaveLength(0)
  })
  it('On route this month is every WON trip starting in the month, whatever its end date', () => {
    const rows = [bk({ trip_start_date: '2026-12-01', trip_end_date: '2026-12-05' }), bk({ trip_start_date: '2026-12-31', trip_end_date: null }),
      bk({ trip_start_date: '2026-11-30', trip_end_date: '2026-12-20' }), bk({ trip_start_date: '2027-01-01' }), bk({ trip_start_date: '2025-12-10' }), bk({ status: 'open' })]
    expect(mapBookings(rows, 'onroute', T).map((b) => b.trip_start_date)).toEqual(['2026-12-01', '2026-12-31'])
  })
  it('a map row carries no medical notes', () => {
    const row = toClientRow(bk({ id: 'b1', travellers: [{ first_name: 'Ann', surname: 'Lee', is_lead: true, dietary_medical: 'coeliac' } as Traveller] }), 'Francés')
    expect(row).toEqual({ id: 'b1', destination: 'camino', name: 'Ann Lee', route: 'Francés', start: '2026-12-01', end: '2026-12-12', clients: 2 })
  })
  it('clientsOf falls back', () => {
    expect(clientsOf({ pax_count: 3, travellers: [] })).toBe(3)
    expect(clientsOf({ pax_count: 0, travellers: [{} as Traveller, {} as Traveller] })).toBe(2)
    expect(clientsOf({ pax_count: null, travellers: [] })).toBe(1)
  })
  it('regionCounts lists all 7 regions with zeros', () => {
    const c = regionCounts([bk({}), bk({ destination: 'jp', pax_count: 4 })])
    expect(c.map((r) => r.id)).toEqual(['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'])
    expect(c[0]).toMatchObject({ clients: 2, bookings: 1 })
    expect(c[6]).toMatchObject({ clients: 4, bookings: 1 })
    expect(c[1]).toMatchObject({ clients: 0, bookings: 0 })
  })
  it('ignores unknown destinations', () => {
    expect(mapBookings([bk({ destination: 'mars' })], 'won', T)).toHaveLength(0)
  })
  it('parseMapView falls back', () => {
    expect([parseMapView('onroute'), parseMapView('x'), parseMapView(undefined)]).toEqual(['onroute', 'won', 'won'])
  })
  it('missingEndCount counts started WON trips from the last 60 days with no usable end', () => {
    const rows = [bk({ trip_end_date: null }), bk({ trip_end_date: '2026-11-01' }), bk({ trip_start_date: '2026-09-01', trip_end_date: null }),
      bk({ trip_start_date: '2027-01-01', trip_end_date: null }), bk({ status: 'open', trip_end_date: null })]
    expect(missingEndCount(rows, T)).toBe(2)
  })
})

describe('parseListDest', () => {
  it.each([['all', 'all'], ['it', 'it'], ['ALL', null], ['xx', null], [undefined, null]])('%s', (v, want) =>
    expect(parseListDest(v as string | undefined)).toBe(want))
})

describe('rankGroups', () => {
  it('lists the 8 largest, groups the rest, drops empties', () => {
    const items = [...Array.from({ length: 10 }, (_, i) => ({ key: `r${i}`, n: 10 - i })), { key: 'z', n: 0 }]
    const { shown, other } = rankGroups(items)
    expect(shown.map((s) => s.key)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'])
    expect(other).toEqual({ n: 3, count: 2 })
  })
  it('has no other group with 8 or fewer', () => expect(rankGroups([{ key: 'a', n: 1 }]).other).toBeNull())
  it('groups for the all scope skip empty groups', () => {
    const rows = [base({ id: 'a', destination: 'it' }), base({ id: 'b', destination: 'it' }), base({ id: 'c', destination: 'jp' })]
    const counts = ['camino', 'it', 'jp'].map((key) => ({ key, n: rows.filter((b) => groupKeyOf(b, 'all') === key).length }))
    expect(rankGroups(counts).shown.map((s) => s.key)).toEqual(['it', 'jp'])
  })
  it('groupKeyOf groups by route within one destination', () => expect(groupKeyOf(base({ route_id: 'r9' }), 'one')).toBe('r9'))
})

describe('dashboard links', () => {
  const ctx = { today: '2026-11-22', userId: 'u' }
  it('parseScope', () => { expect(parseScope('all')).toBe('all'); expect(parseScope('ALL')).toBe('one'); expect(parseScope(undefined)).toBe('one') })
  it('listHref adds dest=all only for the all scope', () => {
    expect(listHref({ view: 'all', from: '2026-11-22', fix: 'noops' }, 'one')).toBe('/bookings?view=all&from=2026-11-22&fix=noops')
    expect(listHref({ view: 'all', fix: 'noops' }, 'all')).toBe('/bookings?view=all&fix=noops&dest=all')
  })
  it('a linked count equals the list it opens', () => {
    const rows = [base({ id: 'a', ops_owner_id: null }), base({ id: 'b', ops_owner_id: 'o' })]
    const p = { view: 'all' as const, from: ctx.today, fix: 'noops' }
    expect(linked(rows, p, ctx, 'one').n).toBe(filterBookings(rows, p, ctx).length)
    expect(linked(rows, p, ctx, 'one').n).toBe(1)
  })
  it('every linked href opens a list with exactly the counted rows', () => {
    const rows = [base({ id: 'a', ops_owner_id: null, route_id: 'r1' }), base({ id: 'b', ops_owner_id: 'o', route_id: 'r2', trip_start_date: '2026-12-01' }), base({ id: 'c', route_id: 'r1', destination: 'it' })]
    const itRows = rows.filter((b) => b.destination === 'it') // a one-destination link opens only that destination's rows
    const sets = [{ view: 'all' as const, from: ctx.today }, { view: 'all' as const, from: ctx.today, fix: 'noops' }, { view: 'all' as const, from: ctx.today, route: 'r1' }, { view: 'next30' as const }, { view: 'attention' as const }]
    const hrefs = [...sets.map((p) => ({ p, rs: rows, ...linked(rows, p, ctx, 'one') })), ...sets.map((p) => ({ p, rs: rows, ...linked(rows, p, ctx, 'all') })), ...sets.map((p) => ({ p, rs: itRows, n: filterBookings(itRows, p, ctx).length, href: listHref(p, 'all', 'it') }))]
    for (const { p, n, href, rs } of hrefs) {
      const sp = new URLSearchParams(href.split('?')[1])
      const back: Record<string, string> = {}
      for (const k of ['view', 'from', 'to', 'route', 'payment', 'checklist', 'fix']) if (sp.get(k)) back[k] = sp.get(k)!
      expect(filterBookings(rs, back as Parameters<typeof filterBookings>[1], ctx).length).toBe(n)
    }
  })
  it('listHref dest replaces dest=all and goes last', () => {
    expect(listHref({ view: 'all', fix: 'noops' }, 'all', 'it')).toBe('/bookings?view=all&fix=noops&dest=it')
    expect(listHref({ view: 'all' }, 'one', 'it')).toBe('/bookings?view=all&dest=it')
  })
  it('a linked href in the all scope ends with dest=all', () => {
    expect(linked([base()], { view: 'all', from: ctx.today, payment: 'deposit_paid' }, ctx, 'all').href.endsWith('&dest=all')).toBe(true)
  })

  it('the dashboard opens on the view in the address, else the view its state belongs to', () => {
    expect(parseDashView({})).toBe('map')
    expect(parseDashView({ view: 'junk' })).toBe('map')
    expect(parseDashView({ q: 'smith' })).toBe('map')
    expect(parseDashView({ range: '6' })).toBe('departures')
    expect(parseDashView({ view: 'attention', q: 'smith' })).toBe('attention')
    expect(dashHref({ view: 'map', scope: 'all' })).toBe('/dashboard?view=map&scope=all')
  })
  it('dashHref keeps map state and scope', () => {
    expect(dashHref({ range: '6', map: 'onroute', q: 'smith', scope: 'all' })).toBe('/dashboard?range=6&map=onroute&q=smith&scope=all')
    expect(dashHref({ scope: 'one' })).toBe('/dashboard')
  })
})

import { bellLabels } from '@/lib/issues'
import { isActivity } from '@/lib/session-timeout'
describe('bell', () => {
  const t = { status: 'og' as const, due_date: '2026-12-12', assigned_at: '2026-12-10T02:00:00+00:00' }
  const before = Date.parse('2026-12-10T01:00:00Z'), after = Date.parse('2026-12-10T03:00:00Z')
  it('labels new, overdue and done tasks', () => {
    expect(bellLabels(t, '2026-12-10', before)).toEqual(['New'])
    expect(bellLabels(t, '2026-12-10', after)).toEqual([])
    expect(bellLabels(t, '2026-12-13', before)).toEqual(['New', 'Overdue'])
    expect(bellLabels({ ...t, status: 'done' }, '2026-12-13', before)).toEqual(['Done'])
  })
  it('checking the bell does not keep a session alive', () => {
    expect(isActivity('/api/bell', false)).toBe(false)
    expect(isActivity('/bookings', true)).toBe(false)
    expect(isActivity('/bookings', false)).toBe(true)
  })
})

describe('CS desk', () => {
  const tpl = (o: Partial<CsTemplate>): CsTemplate => ({ id: 't', kind: 'welcome', name: 'n', codes: [], words: [], route: null, town: null, subject: null, body: '', active: true, ...o })
  const item = (o: Partial<DueItem>): DueItem => ({ kind: 'welcome', due: '2027-01-10', booking_id: 'b', traveller_id: 't', first_name: 'Ann', surname: 'Lee', destination: 'Japan', trip_code: null, about: '', ...o })
  it('builds one row per due traveller, with the name and date copied', () => {
    expect(messageRows([item({ first_name: 'Ann', surname: 'Lee', due: '2027-01-10', booking_id: 'b1', traveller_id: 't1', destination: 'jp' })], 'skipped', 'Group booking')).toEqual([
      { kind: 'welcome', state: 'skipped', reason: 'Group booking', booking_id: 'b1', traveller_id: 't1', client_name: 'Ann Lee', destination: 'jp', message_date: '2027-01-10' },
    ])
  })
  it('tells the second person who already sent it', () => {
    expect(takenMessage({ state: 'sent', by: 'Alex', at: '9 Jan, 10:00 am Sydney' })).toBe('Already sent by Alex, 9 Jan, 10:00 am Sydney')
    expect(takenMessage({ state: 'skipped', by: 'Alex', at: '9 Jan, 10:00 am Sydney' })).toBe('Alex marked this Do not send, 9 Jan, 10:00 am Sydney')
    expect(takenMessage(null)).toBe('This is no longer due')
  })
  it('Friday looks ahead to Sunday, across a month end too', () => {
    expect(windowEnd('2027-01-08')).toBe('2027-01-10')
    expect(windowEnd('2027-04-30')).toBe('2027-05-02')
    expect(windowEnd('2027-01-09')).toBe('2027-01-09')
  })
  it('reads only well-formed keys', () => {
    const u = '11111111-1111-4111-8111-111111111111'
    expect(itemKey({ kind: 'welcome', traveller_id: u })).toBe(`welcome:${u}`)
    expect(parseItemKey(`welcome:${u}`)).toEqual({ kind: 'welcome', traveller_id: u })
    for (const bad of [undefined, '', 'Welcome:' + u, 'THANKS:' + u, 'other:' + u, 'welcome:1', 'welcome:' + u + ',x']) expect(parseItemKey(bad)).toBeNull()
  })
  it('a trip-code match beats a word match, which beats a general letter', () => {
    const all = [tpl({ id: 'code', codes: ['JPK'] }), tpl({ id: 'word', words: ['kumano'] }), tpl({ id: 'any' })]
    const ids = (o: Partial<DueItem>) => templatesFor(item(o), all).map((t) => t.id)
    expect(ids({ trip_code: 'JPK1KK_2027.01.10', about: 'Kumano Kodo' })).toEqual(['code'])
    expect(ids({ trip_code: 'ZZZ1', about: 'The KUMANO Kodo' })).toEqual(['word'])
    expect(ids({ trip_code: null, about: '' })).toEqual(['any'])
  })
  it('ignores stray spaces around the trip code and the template codes', () => {
    const ids = (code: string, codes: string[]) => templatesFor(item({ trip_code: code }), [tpl({ id: 'c', codes })]).map((t) => t.id)
    expect(ids(' JPK1KK ', ['JPK'])).toEqual(['c'])
    expect(ids('JPK1KK', [' JPK '])).toEqual(['c'])
    expect(ids('JPK1KK', ['  '])).toEqual([])
  })
  it('each trip gets its own welcome, and a trip naming two walks gets both', () => {
    const all = [tpl({ id: 'kumano', codes: ['JPK'] }), tpl({ id: 'nakasendo', codes: ['JPN'] }), tpl({ id: 'qc', words: ['queen charlotte'] }), tpl({ id: 'at', words: ['abel tasman'] })]
    const ids = (o: Partial<DueItem>) => templatesFor(item(o), all).map((t) => t.id)
    expect(ids({ trip_code: 'JPK1KK_2027.01.10' })).toEqual(['kumano'])
    expect(ids({ about: 'Queen Charlotte Track' })).toEqual(['qc'])
    expect(ids({ about: 'Abel Tasman & Queen Charlotte' })).toEqual(['qc', 'at'])
  })
  it('words match whole words only', () => {
    expect(templatesFor(item({ about: 'Kumanos' }), [tpl({ words: ['kumano'] })])).toEqual([])
  })
  it('matches a multi-word phrase as consecutive whole words', () => {
    const m = (about: string, w: string) => templatesFor(item({ about }), [tpl({ words: [w] })]).length
    expect(m('NZS5QC: Queen Charlotte Track - 5 Day', 'queen charlotte')).toBe(1)
    expect(m('Abel-Tasman Coast', 'abel tasman')).toBe(1)
    expect(m('Abel Tasman', 'abel-tasman')).toBe(1)
    expect(m('Charlotte and the queen', 'queen charlotte')).toBe(0)
    expect(m('Kumanos', 'kumano')).toBe(0)
    expect(m('Kumano', ' ')).toBe(0)
  })
  it('offers only active letters of the right kind', () => {
    expect(templatesFor(item({ trip_code: 'JPK1' }), [tpl({ codes: ['JPK'], active: false }), tpl({ codes: ['JPK'], kind: 'thanks' })])).toEqual([])
  })
  it('fills names and reports what is left', () => {
    expect(fillText('Hi [First Name], from [PI Agent First Name]. [Destination]', 'ANN', 'Sam Taylor')).toEqual({ text: 'Hi Ann, from Sam. [Destination]', left: ['[Destination]'] })
    expect(fillText('Hi [Name]],', 'Bo', 'Sam').text).toBe('Hi Bo,')
    expect(fillText('Hi [First Name],', '  ', 'Sam')).toEqual({ text: 'Hi [First Name],', left: ['[First Name]'] })
  })
  it('cleans first names and is safe with $', () => {
    expect(fillText('[Name]', 'Mrs Ann', '').text).toBe('Ann')
    expect(fillText('[Name]', 'McDonald', '').text).toBe('McDonald')
    expect(fillText('[Name]', 'Al$&Bo', '').text).toBe('Al$&Bo')
    expect(fillText('[PI Agent First Name]', 'Bo', '').left).toEqual(['[PI Agent First Name]'])
  })
  it('splits alternative subjects and drops the Title label', () => {
    expect(subjectsOf('Title: \n\nWell done\n\nThank you')).toEqual(['Well done', 'Thank you'])
    expect(subjectsOf(null)).toEqual([])
  })
})

describe('CS desk: the Sent tab', () => {
  it('searches for the typed text itself, not as a pattern', () => {
    expect(likeText('smith')).toBe('%smith%')
    expect(likeText('50%_a\\b')).toBe('%50\\%\\_a\\\\b%')
    expect(likeText("O'Neil, (Jo) \"J\"")).toBe("%O'Neil, (Jo) \"J\"%")
    expect(likeText('a*b')).toBe('%a_b%') // PostgREST reads * as %, and has no escape for it
  })
  it('keeps only filters that mean something', () => {
    expect(sentFilters({ q: ' jo ', kind: 'other', who: 'u1', from: '2026-12-01', to: '2028-02-29', reply: 'no', page: '2', edit: 'x' }, ['u1']))
      .toEqual({ q: 'jo', kind: 'other', who: 'u1', from: '2026-12-01', to: '2028-02-29', reply: 'no' })
    expect(sentFilters({ q: '  ', kind: 'toString', who: 'u2', from: '2026-02-30', to: 'soon', reply: 'maybe' }, ['u1'])).toEqual({})
    expect(sentFilters({ q: ['a', 'b'], from: '0000-01-01', to: '2026-13-01' }, [])).toEqual({})
  })
  it('falls back to a real page', () => {
    expect(['2', undefined, 'abc', '-1', '0', '1.5', '99', '1e400'].map((v) => pageNumber(v, 120, 50))).toEqual([2, 1, 1, 1, 1, 1, 3, 3])
    expect(pageNumber('4', 0, 50)).toBe(1)
  })
})
