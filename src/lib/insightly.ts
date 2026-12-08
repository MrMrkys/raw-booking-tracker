import { parseMoney } from './numbers'
import { matchRoute } from './routes'

export type Flat = Record<string, unknown>
/** The linked Insightly contact: the lead traveller. `dietary_medical` is already formatted, one line per item. */
export type Contact = { first_name: string; last_name: string; dietary_medical?: string | null; id?: number } | null
type Route = { id: string; name: string; code_prefix: string | null; active?: boolean; destination?: string }
type Agent = { id: string; email: string; role: string | null; active: boolean }
/** Everything the mapping reads from Insightly for one opportunity. */
export type Fetched = { flat: Flat; contact: Contact; ownerEmail: string | null; agency: string | null }

const API = () => (process.env.INSIGHTLY_API_URL || 'https://api.na1.insightly.com/v3.1').replace(/\/$/, '')
export const crmUrl = () => (process.env.INSIGHTLY_CRM_URL || 'https://crm.na1.insightly.com').replace(/\/$/, '')

/** Read-only: the app never writes to Insightly (FR-I1). */
export async function insightlyGet(path: string): Promise<unknown> {
  const key = process.env.INSIGHTLY_API_KEY
  if (!key) throw new Error('INSIGHTLY_API_KEY is not set')
  const res = await fetch(`${API()}${path}`, { headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`, Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`Insightly ${res.status} on ${path.split('?')[0]}`)
  return res.json()
}

/** The REST API returns custom fields as a list; the rest of this file works on one flat object. */
export function flattenOpportunity(raw: Record<string, unknown>): Flat {
  const out: Flat = { ...raw }
  for (const f of (raw.CUSTOMFIELDS as { FIELD_NAME?: string; FIELD_VALUE?: unknown }[] | undefined) ?? []) {
    if (f.FIELD_NAME) out[f.FIELD_NAME] = f.FIELD_VALUE
  }
  return out
}

/** Dietary and medical items on the Insightly contact (spec 004, owner decision 28 Nov: medical details are synced too). */
const HEALTH: { label: string; flag?: string; details: string }[] = [
  { label: 'Dietary', flag: 'CONTACT_FIELD_12', details: 'CONTACT_FIELD_43' },
  { label: 'Allergies', flag: 'CONTACT_FIELD_31', details: 'CONTACT_FIELD_40' },
  { label: 'Asthma, diabetes or epilepsy', flag: 'CONTACT_FIELD_34', details: 'CONTACT_FIELD_4' },
  { label: 'Blood pressure or heart', flag: 'CONTACT_FIELD_33', details: 'CONTACT_FIELD_38' },
  { label: 'Regular medication', flag: 'CONTACT_FIELD_32', details: 'CONTACT_FIELD_45' },
  { label: 'Significant illness or hospitalisation', flag: 'CONTACT_FIELD_30', details: 'CONTACT_FIELD_44' },
]
/** One line per item answered with something other than No/blank, e.g. "Dietary: Vegetarian, no mushrooms". */
export function formatHealth(c: Flat): string | null {
  const lines: string[] = []
  for (const h of HEALTH) {
    const flag = text(c[h.flag ?? ''])
    const details = text(c[h.details])
    const flagSays = flag && !/^(no|converted)$/i.test(flag) ? flag : null
    if (h.label === 'Dietary') {
      const v = [flagSays && !/^yes/i.test(flagSays) ? flagSays : null, details].filter(Boolean).join(', ')
      if (v) lines.push(`${h.label}: ${v}`)
    } else if (details || (flagSays && /^yes/i.test(flagSays))) {
      lines.push(`${h.label}: ${details ?? 'Yes (no details given)'}`)
    }
  }
  return lines.length ? lines.join('\n') : null
}

export async function fetchContact(cid: number | string): Promise<Contact> {
  const c = flattenOpportunity((await insightlyGet(`/Contacts/${cid}`)) as Record<string, unknown>)
  return { id: Number(cid), first_name: String(c.FIRST_NAME ?? '').trim(), last_name: String(c.LAST_NAME ?? '').trim(), dietary_medical: formatHealth(c) }
}

export async function fetchOpportunity(id: number): Promise<Fetched> {
  const flat = flattenOpportunity((await insightlyGet(`/Opportunities/${id}`)) as Record<string, unknown>)
  let contact: Contact = null
  try {
    const raw = (await insightlyGet(`/Opportunities/${id}/Links`)) as Record<string, unknown>[] | { LINKS?: Record<string, unknown>[] }
    const links = Array.isArray(raw) ? raw : raw.LINKS ?? []
    const l = links.find((x) => x.CONTACT_ID || String(x.LINK_OBJECT_NAME ?? '').toLowerCase() === 'contact')
    const cid = (l && (l.CONTACT_ID ?? l.LINK_OBJECT_ID)) ?? flat.Linked_Contact__c
    if (cid) contact = await fetchContact(cid as number)
  } catch { /* the lead name falls back to the opportunity title */ }
  let ownerEmail: string | null = null
  // Sales agent = User Responsible only (owner, 28 Nov). No User Responsible means no sales agent: the record owner is
  // not used, because it is usually the account that created the record, not the person selling.
  const owner = flat.RESPONSIBLE_USER_ID
  if (owner) {
    try { ownerEmail = String(((await insightlyGet(`/Users/${owner}`)) as Record<string, unknown>).EMAIL_ADDRESS ?? '').toLowerCase() || null } catch { /* flagged in the note */ }
  }
  let agency: string | null = null
  if (flat.Agent__c) {
    try { agency = text(((await insightlyGet(`/Organisations/${flat.Agent__c}`)) as Record<string, unknown>).ORGANISATION_NAME) } catch { /* falls back to Agent Name */ }
  }
  return { flat, contact, ownerEmail, agency }
}

const text = (v: unknown) => { const s = v == null ? '' : String(v).trim(); return s || null }
const day = (v: unknown) => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v ?? '')); return m ? m[1] : null }
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/[$,\s]/g, '')); return v != null && String(v).trim() !== '' && Number.isFinite(n) ? n : null }
const round2 = (n: number) => Math.round(n * 100) / 100

/** Owner rule 1 Dec 2026: the tracker only holds walks starting on or after this date. Earlier walks are ignored by the
 *  webhook and the sweep, for new bookings AND updates. (Replaces the 27 Nov rule: 2027+ always, older Open enquiries
 *  under 30 days old, WON always.) */
export const FIRST_WALK_DATE = '2027-01-01'
/** Trip Start Date as given by Insightly ('yyyy-mm-dd'), or null when blank. The name date is not used: no guessing. */
export const startDateOf = (f: Flat) => day(f.OPPORTUNITY_FIELD_3)
/** Return / End date (the last day of the walk) as given by Insightly, or null when blank. */
export const endDateOf = (f: Flat) => day(f.OPPORTUNITY_FIELD_24)
/** The one wording for an end date that is not copied; the sync and the backfill compare notes by it. */
export const endBeforeStart = (end: string, start: string) => `the Insightly end date (${end}) is before the trip start date (${start}); not copied`
/** Skip reason when the walk starts before FIRST_WALK_DATE, else null. */
export function beforeFirstWalk(start: string | null | undefined): string | null {
  return start && start < FIRST_WALK_DATE ? `Walk starts ${start}, before ${FIRST_WALK_DATE.slice(0, 4)}` : null
}

/** Booking fields Insightly owns (spec 004 mapping table). The sync may only write these. */
export const INSIGHTLY_BOOKING_FIELDS = [
  'trip_code', 'vt_ref', 'trip_start_date', 'trip_end_date', 'trip_description', 'opportunity_name', 'status', 'date_booked', 'deposit_paid',
  'price_pp', 'discount_pp', 'pax_count', 'date_leaving_aus', 'travel_agent_name', 'sales_agent_id', 'special_requests', 'client_expectations',
] as const
/** Lead-traveller fields Insightly owns. */
export const INSIGHTLY_LEAD_FIELDS = ['first_name', 'surname', 'room_type', 'bike_height', 'dietary_medical'] as const

export const tripPrefix = (f: Flat) => text(f.OPPORTUNITY_FIELD_23) ?? text(String(f.OPPORTUNITY_NAME ?? '').split(' / ')[0])
const stateOf = (f: Flat) => String(f.OPPORTUNITY_STATE ?? 'OPEN').trim().toLowerCase()

/** The date written in the opportunity name ("ESI1SL / 2027.03.30 / ..."), if any. */
export function nameDate(f: Flat): string | null {
  const m = /(\d{4})[.\-/](\d{2})[.\-/](\d{2})/.exec(String(f.OPPORTUNITY_NAME ?? ''))
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/**
 * The website makes one opportunity per passenger. Passengers who booked together share the trip code, start date and
 * the group name in square brackets in the title ("POCP08 / 2027.09.04 / Andrew Moore [Andrew and Tracy] / ...").
 * Returns "<trip code>_<yyyy.mm.dd>|<group name>" in lower case. With no group name it is
 * "<trip code>_<yyyy.mm.dd>|surname <surname>" when a surname is given, otherwise null.
 */
export function groupKey(f: Flat, surname?: string | null): string | null {
  const name = String(f.OPPORTUNITY_NAME ?? '')
  const g = /\[([^\]]*)\]/.exec(name)?.[1]?.replace(/\s+/g, ' ').trim()
  const prefix = tripPrefix(f)
  const start = day(f.OPPORTUNITY_FIELD_3) ?? nameDate(f)
  if (!prefix || !start) return null
  const when = `${prefix}_${start.replace(/-/g, '.')}`
  // No group name (the website sends "[]" for some bookings): same trip, same start date and same surname is the group
  // (owner, 29 Nov 2026, the standard until the logic is reworked).
  const same = String(surname ?? '').replace(/\s+/g, ' ').trim()
  if (!g) return same ? `${when}|surname ${same}`.toLowerCase() : null
  return `${when}|${g}`.toLowerCase()
}

/** Sale price per person: (Deposit Amount + Booking Balance Amount) is the price of the whole booking, divided by the
 *  passenger count (owner, 28 Nov). Both are text fields in Insightly. Falls back to Bid Amount when both are blank. */
export function pricePerPerson(f: Flat): { value: number | null; check?: string } {
  const pax = num(f.PAX_Count__c)
  const by = pax && pax > 0 ? pax : 1
  const dep = parseMoney(f.OPPORTUNITY_FIELD_34)
  const bal = parseMoney(f.OPPORTUNITY_FIELD_35)
  if (dep.text || bal.text) return { value: null, check: `deposit or balance amount in Insightly is not a number ("${dep.text ?? bal.text}"); price not changed` }
  if (dep.value != null || bal.value != null) return { value: round2(((dep.value ?? 0) + (bal.value ?? 0)) / by), check: pax ? undefined : 'Passenger count is blank in Insightly, so the price is for one traveller; confirm it' }
  const bid = num(f.BID_AMOUNT)
  if (bid == null) return { value: null }
  return { value: round2(bid / by), check: `deposit and balance are blank in Insightly; price per person is the bid amount ${bid} divided by ${pax ?? 1}; confirm it` }
}

export type Owned = { booking: Record<string, unknown>; lead: Record<string, unknown>; checks: string[] }

/** The Insightly-owned values for a booking (create and update). Blank Insightly values are left out, so they never
 *  clear what staff typed (FR-007). The sales agent is left out when the Insightly user is not an app user. */
export function ownedFields(x: Fetched, users: Agent[]): Owned {
  const f = x.flat
  const checks: string[] = []
  const b: Record<string, unknown> = {}
  const put = (k: string, v: unknown) => { if (v != null && v !== '') b[k] = v }

  const state = stateOf(f)
  if (['open', 'won', 'lost', 'abandoned', 'suspended'].includes(state)) put('status', state)
  const prefix = tripPrefix(f)
  const start = day(f.OPPORTUNITY_FIELD_3)
  put('trip_start_date', start)
  const end = endDateOf(f)
  if (end && start && end < start) checks.push(endBeforeStart(end, start))
  else put('trip_end_date', end)
  if (prefix && start) put('trip_code', `${prefix}_${start.replace(/-/g, '.')}`)
  put('vt_ref', text(f.VT_reference__c) ?? text(f.VT_reference___c))
  put('trip_description', text(f.OPPORTUNITY_DETAILS))
  put('opportunity_name', text(f.OPPORTUNITY_NAME))
  put('date_booked', day(f.OPPORTUNITY_FIELD_25) ?? day(f.DATE_CREATED_UTC))
  if (state === 'won') put('deposit_paid', day(f.ACTUAL_CLOSE_DATE))
  const price = pricePerPerson(f)
  put('price_pp', price.value)
  if (price.check) checks.push(price.check)
  // Discount Amount is already per passenger (owner, 28 Nov): not divided.
  const disc = num(f.DiscountAmount__c)
  put('discount_pp', disc != null && disc >= 0 ? disc : null)
  const pax = num(f.PAX_Count__c)
  put('pax_count', pax && pax >= 1 && pax <= 99 ? Math.round(pax) : null)
  put('date_leaving_aus', day(f.OPPORTUNITY_FIELD_11))
  put('travel_agent_name', x.agency ?? text(f.OPPORTUNITY_FIELD_15))
  put('special_requests', text(f.Special_Requests__c))
  put('client_expectations', text(f.Customer_Expectations__c))
  const agent = x.ownerEmail ? users.find((u) => u.active && u.role && u.email.toLowerCase() === x.ownerEmail) : undefined
  if (agent) put('sales_agent_id', agent.id)

  const named = start && nameDate(f)
  if (named && named !== start) checks.push(`the date in the opportunity name (${named}) differs from the trip start date (${start})`)

  const lead: Record<string, unknown> = {}
  const putL = (k: string, v: unknown) => { if (v != null && v !== '') lead[k] = v }
  putL('first_name', text(x.contact?.first_name))
  putL('surname', text(x.contact?.last_name))
  putL('dietary_medical', x.contact?.dietary_medical ?? null)
  const room = String(f.Room_Type__c ?? '').toLowerCase()
  putL('room_type', /single|solo/.test(room) ? 'single' : /double|twin/.test(room) ? 'double_twin' : null)
  putL('bike_height', text(f.OPPORTUNITY_FIELD_33))
  return { booking: b, lead, checks }
}

export type Mapped =
  | { skip: string }
  | { booking: Record<string, unknown>; traveller: Record<string, unknown>; note: string }

/** An old-sheet booking found by VT reference is linked only when the opportunity's route is in the same destination:
 *  VT references repeat across products (8 Dec 2026, two Camino bookings matched UK/NZ trips). No route: linked as before. */
export function legacyLinkAllowed(f: Flat, legacyRouteId: string, routes: Route[]): boolean {
  const opp = matchRoute(tripPrefix(f), routes)
  const legacy = routes.find((r) => r.id === legacyRouteId)
  return !opp || !legacy || opp.destination === legacy.destination
}

/** A passenger joins a booking found by VT reference or parent opportunity only when both routes are in one destination. */
export function sameDestination(f: Flat, bookingRouteId: string, routes: Route[]): boolean {
  const opp = matchRoute(tripPrefix(f), routes)
  const booking = routes.find((r) => r.id === bookingRouteId)
  return !!opp && !!booking && opp.destination === booking.destination
}

/** Rules that decide whether a NEW booking is made. They never apply to updates of an existing booking (owner, 28 Nov). */
export function createGate(f: Flat, routes: Route[]): { skip: string } | { route: Route; start: string; prefix: string } {
  const id = num(f.OPPORTUNITY_ID ?? f.RECORD_ID)
  if (!id) return { skip: 'No opportunity number' }
  const state = stateOf(f)
  if (state !== 'open' && state !== 'won') return { skip: `Opportunity is ${state.toUpperCase()}` }
  const early = beforeFirstWalk(startDateOf(f))
  if (early) return { skip: early }
  const prefix = tripPrefix(f)
  const route = matchRoute(prefix, routes.filter((r) => r.active !== false))
  if (!route || !prefix) return { skip: `No route is set up for trip code "${prefix ?? 'blank'}"` }
  const start = day(f.OPPORTUNITY_FIELD_3)
  if (!start) return { skip: 'No trip start date on the opportunity' }
  return { route, start, prefix }
}

/** Pure mapping from an Insightly Opportunity to a NEW booking. Anything uncertain goes into the note. */
export function mapOpportunity(f: Flat, contact: Contact, ownerEmail: string | null, routes: Route[], users: Agent[], now = new Date(), agency: string | null = null): Mapped {
  const gate = createGate(f, routes)
  if ('skip' in gate) return gate
  const id = num(f.OPPORTUNITY_ID ?? f.RECORD_ID)!
  const o = ownedFields({ flat: f, contact, ownerEmail, agency }, users)
  const checks = [...o.checks]
  if (o.booking.status === 'won' && !o.booking.deposit_paid) checks.push('Insightly says WON; enter the deposit date')

  const parts = String(f.OPPORTUNITY_NAME ?? '').split(' / ').map((s) => s.trim())
  // Insightly Description is the trip description (owner, 28 Nov); the route part of the name is the fallback.
  const description = o.booking.trip_description ?? (parts.length >= 5 ? parts[3] : text(f.OPPORTUNITY_NAME))

  let first = String(o.lead.first_name ?? '')
  let last = String(o.lead.surname ?? '')
  if (!first && !last) {
    const lead = (parts[2] ?? '').replace(/\[.*$/, '').trim()
    const i = lead.lastIndexOf(' ')
    first = i > 0 ? lead.slice(0, i) : lead
    last = i > 0 ? lead.slice(i + 1) : ''
    checks.push('lead name taken from the opportunity title (no linked contact found)')
  }
  if (!first) first = 'Unknown'
  if (!last) last = 'Unknown'

  const salesAgent = (o.booking.sales_agent_id as string | undefined) ?? null
  if (!salesAgent) checks.push(f.RESPONSIBLE_USER_ID
    ? `the User Responsible in Insightly (${ownerEmail ?? 'unknown'}) is not an app user, so the sales agent is blank`
    : 'no User Responsible in Insightly, so the sales agent is blank')
  const group = text(f.OPPORTUNITY_FIELD_14)

  const booking = {
    ...o.booking,
    route_id: gate.route.id, trip_start_date: gate.start, trip_code: `${gate.prefix}_${gate.start.replace(/-/g, '.')}`,
    trip_description: description, sales_agent_id: salesAgent,
    insightly_id: id, insightly_url: `${crmUrl()}/details/Opportunity/${id}`,
    source: 'insightly', needs_review: true,
  }
  const traveller = { first_name: first, surname: last, is_lead: true, position: 0, room_type: o.lead.room_type ?? null, bike_height: o.lead.bike_height ?? null, dietary_medical: o.lead.dietary_medical ?? null }
  const note = [
    `Created automatically from Insightly opportunity ${id}.`,
    group ? `Group / travelling with (from Insightly): ${group}.` : null,
    'Only the lead traveller comes across. Add the other travellers here.',
    checks.length ? `Please check: ${checks.join('; ')}.` : null,
  ].filter(Boolean).join(' ')
  return { booking, traveller, note }
}

/** What an update would change, decided before it is applied, plus anything staff must check. Pure, for tests. */
export type Current = { status: string; deposit_paid: string | null; route_id: string; vt_ref: string | null; trip_start_date: string | null; trip_end_date: string | null; insightly_values?: Record<string, unknown> | null }
export function updateChecks(f: Flat, o: Owned, cur: Current, routes: Route[], vtTakenElsewhere: boolean): { booking: Record<string, unknown>; checks: string[] } {
  const booking = { ...o.booking }
  const checks = [...o.checks]
  const prefix = tripPrefix(f)
  const route = matchRoute(prefix, routes)
  // The route is never changed automatically (owner, 28 Nov): a new prefix is flagged instead.
  if (prefix && route?.id !== cur.route_id) {
    checks.push(`Insightly trip code ${prefix} ${route ? `now belongs to ${route.name}` : 'matches no Camino route'}; the route was not changed`)
  }
  if (booking.vt_ref && vtTakenElsewhere) {
    checks.push(`Insightly VT reference ${booking.vt_ref} is already on another booking; not copied`)
    delete booking.vt_ref
  }
  if (!startDateOf(f)) checks.push('Trip Start Date is blank in Insightly; the start date in the tracker was kept')
  if (cur.status === 'won' && booking.status === 'open') checks.push('Insightly moved this booking from WON back to Open; the deposit date was kept')
  // The deposit date only fills a blank (FR-012).
  if (cur.deposit_paid) delete booking.deposit_paid
  // The end date is checked against the start the booking will have after this update. Like apply_insightly_update,
  // Insightly's start only replaces the tracker's when Insightly itself changed it since the last value received.
  const sent = booking.trip_start_date as string | undefined
  const start = sent && sent !== cur.insightly_values?.trip_start_date ? sent : cur.trip_start_date
  const end = booking.trip_end_date as string | undefined
  if (end && start && end < start) {
    const c = endBeforeStart(end, start)
    if (!checks.includes(c)) checks.push(c)
    delete booking.trip_end_date
  } else if (!end && start !== cur.trip_start_date && cur.trip_end_date && start && cur.trip_end_date < start) {
    checks.push(`the trip end date (${cur.trip_end_date}) is now before the new start date (${start}); please check`)
  }
  return { booking, checks }
}

/**
 * The fields a patch would really change, by the same rules as apply_insightly_update / apply_insightly_traveller:
 * a blank is never sent, a field changes only when Insightly's value differs from the last one received AND from the
 * current value, and the deposit date is only filled when blank. Used for the dry-run log, so it lists real changes.
 */
export function realChanges(patch: Record<string, unknown>, cur: Record<string, unknown>, seen: Record<string, unknown> = {}): string[] {
  const same = (a: unknown, b: unknown) => a != null && b != null && String(a) === String(b)
  return Object.entries(patch).filter(([k, v]) => {
    if (v == null) return false
    if (same(seen[k], v) || same(cur[k], v)) return false
    if (k === 'deposit_paid' && cur.deposit_paid != null) return false
    return true
  }).map(([k]) => k)
}

/** Which Activity filters a webhook or catch-up result belongs to; every row is in 'all'. */
export function activityGroups(result: string): string[] {
  const g = result === 'created' || result === 'added_traveller' ? 'new'
    : result === 'updated' || result === 'would_update' || result === 'unchanged' ? 'updates'
    : result === 'skipped' || result === 'failed' ? result : null
  return g ? ['all', g] : ['all']
}
