import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/lib/import/files'
import { parseImport, rowStatus, splitRefs, type Cell, type ImportOptions } from '@/lib/import/parse'

const opts: ImportOptions = {
  routeId: 'route-default',
  routes: [{ id: 'route-frances', code_prefix: 'FRC' }],
  users: [{ id: 'u-liz', display_name: 'Liz Tan' }],
  defaultYear: 2027, logYear: 2026,
}

// Headers copied from the 2027 Camino workbook (first column has no header text, as in the sheets).
const H = ['', 'App', 'transfers', 'Bags', 'Dietery req', 'On Trail Issues', 'OPS STAFF', 'SPECIAL REQUESTS', 'VT REFERENCE', 'TRIP CODE',
  'Client Name', 'Client Surname', 'Trip Start date', 'Trip Description', 'Date booked', 'Client Expectations',
  'Date Welcome letter sent', 'Date Dep Paid', 'Sale price pp', 'Discount $', 'Sale price pp less DIS', 'Margin at sell Before DIS',
  'Margin at sell After DIS', 'Date Requested', 'Margin at confirmation', 'Date Paid in Full', 'Date Pack mailed',
  'Date APP & PDF sent', 'Date leaving Aust if early', 'Travel agent Name', 'Dietary requirements / medical conditions',
  'Height for Bike Trips', 'PI Contact Y/N', 'PI Contacted re Insurance, address & contact details', 'PI Add-Ons Requested',
  'PI Add-Ons Confirmed', 'Additional PI Follow-Up', 'Total Sales Price AUD SE', 'Margin', 'Date', 'Notes']

function row(o: Record<string, Cell>): Cell[] {
  const idx = new Map(H.map((h, i) => [h, i]))
  const r: Cell[] = H.map(() => null)
  for (const [k, v] of Object.entries(o)) {
    if (!idx.has(k)) throw new Error('unknown header ' + k)
    r[idx.get(k)!] = v
  }
  return r
}

const sample: Cell[][] = [
  H,
  // panel text above the data, as at the top of the real tabs
  row({ 'Client Name': '01 Jan - 16 May Monforte de Lemos: Parador closed BLACKOUT' }),
  row({ 'VT REFERENCE': 'A36907', 'TRIP CODE': 'ESC1FL_2027.04.17', 'Client Name': 'Jane', 'Client Surname': 'Smith', 'Trip Start date': '17/4/27',
    'Trip Description': '13 day Sarria to Finisterre- DOUBLE', 'Date booked': new Date('2026-06-11T00:00:00.000Z'), 'Date Dep Paid': '22/6/26',
    'Sale price pp': 8350, 'Discount $': 100, 'Sale price pp less DIS': 8250, 'Margin at sell After DIS': 0.45, 'Margin at sell Before DIS': '46%',
    Bags: '1 bag direct to Santiago', 'OPS STAFF': '06/11 MN', 'PI Contact Y/N': 'y', 'PI Contacted re Insurance, address & contact details': '14JUL | NB Add on',
    'Dietery req': 'Vegetarian', 'Date Pack mailed': 'POC phrasebook', 'Margin': 'multiple bookings' }),
  // second traveller on the same booking, typed with ditto marks
  row({ 'VT REFERENCE': '"', 'TRIP CODE': '"', 'Client Name': 'Tom', 'Client Surname': 'Smith', 'Trip Start date': '"', 'Dietary requirements / medical conditions': 'Nut allergy', 'Height for Bike Trips': '180cm' }),
  // two refs in one cell, route from trip-code prefix, year-less start date
  row({ 'VT REFERENCE': 'A41000/ A41001', 'TRIP CODE': 'FRC140', 'Client Name': 'Ana', 'Client Surname': 'Lopez', 'Trip Start date': '25 Apr', 'Trip Description': 'Single room', 'Margin at sell After DIS': 'N/A' }),
  // no VT reference yet, wrong-year deposit date, net price mismatch
  row({ 'VT REFERENCE': 'TBD', 'Client Name': 'Bo', 'Client Surname': 'Chen', 'Trip Start date': '2 May 2027', 'Date booked': '13/7/26', 'Date Dep Paid': '13/7/27',
    'Sale price pp': 5000, 'Discount $': 0, 'Sale price pp less DIS': 4000, 'Date Requested': '4/6 MN' }),
  // a name but no reference or date: not a booking
  row({ 'Client Name': 'see tab 2', 'Client Surname': 'for details' }),
  // booking row without a readable start date
  row({ 'VT REFERENCE': 'A50000', 'Client Name': 'Cy', 'Client Surname': 'Dunn', 'Trip Start date': 'sometime in May' }),
  row({ 'VT REFERENCE': 'A50001', 'Client Name': 'Di', 'Client Surname': 'Eng', 'Trip Start date': '1/5/27', 'Total Sales Price AUD SE': 13000 }),
]

describe('splitRefs', () => {
  it('splits two refs but keeps one ref that contains slashes', () => {
    expect(splitRefs('A36907/ A36908')).toEqual(['A36907', 'A36908'])
    expect(splitRefs('A1, A2 & A3')).toEqual(['A1', 'A2', 'A3'])
    expect(splitRefs('ITI/09360/A34788')).toEqual(['ITI/09360/A34788'])
    expect(splitRefs('TBD')).toEqual([])
  })
})

describe('parseImport on sheet-shaped rows', () => {
  const r = parseImport(sample, opts)
  const by = (ref: string) => r.rows.find((x) => x.booking.vt_ref === ref)!

  it('skips panel text and name-only rows, and reports why', () => {
    expect(r.skipped.map((s) => s.row)).toEqual([2, 7])
    expect(r.rows).toHaveLength(5)
  })

  it('groups ditto rows into one booking with two travellers', () => {
    const b = by('A36907')
    expect(b.rows).toEqual([3, 4])
    expect(b.travellers.map((t) => [t.first_name, t.dietary_medical, t.bike_height])).toEqual([['Jane', 'Vegetarian', null], ['Tom', 'Nut allergy', '180cm']])
    expect(b.travellers[0].is_lead).toBe(true)
    expect(b.travellers[0].room_type).toBe('double_twin')
    expect(b.booking.trip_start_date).toBe('2027-04-17')
  })

  it('reads dates, prices and margins', () => {
    const b = by('A36907').booking
    expect(b).toMatchObject({ date_booked: '2026-06-11', deposit_paid: '2026-06-22', price_pp: 8350, discount_pp: 100, margin_after_dis: 45, margin_before_dis: 46 })
    expect(rowStatus(by('A36907'))).toBe('warning') // checklist text needs review
  })

  it('moves text from date and margin columns into notes and legacy, dropping nothing', () => {
    const x = by('A36907')
    expect(x.notes.map((n) => n.body)).toContain('Imported pack mailed: POC phrasebook')
    expect(x.booking.legacy).toMatchObject({ Margin: 'multiple bookings' })
    expect(by('A50001').booking.legacy).toMatchObject({ 'Total Sales Price AUD SE': '13000' })
  })

  it('turns Ops and Manila text into dated log entries, keeping the original text', () => {
    const x = by('A36907')
    expect(x.logs).toEqual([
      { kind: 'manila', entry_date: '2026-07-14', type: 'addon_followup', body: '14JUL | NB Add on' },
      { kind: 'ops', entry_date: '2026-11-06', type: null, body: '06/11 MN' },
    ])
    expect(x.booking.may_contact).toBe('yes')
  })

  it('imports checklist free text as a note with status Not done', () => {
    expect(by('A36907').checklist).toEqual([{ item: 'bags_booked', status: 'not_done', note: '1 bag direct to Santiago' }])
  })

  it('splits two refs, picks the route from the trip-code prefix and infers the year', () => {
    const x = by('A41000')
    expect(x.booking).toMatchObject({ extra_vt_refs: ['A41001'], route_id: 'route-frances', trip_start_date: '2027-04-25', margin_after_dis: null })
    expect(x.travellers[0].room_type).toBe('single')
    expect(x.warnings).toContain('Trip start year assumed to be 2027')
  })

  it('imports a booking without a VT reference and warns about suspicious dates and net price', () => {
    const x = r.rows.find((y) => y.travellers[0].surname === 'Chen')!
    expect(x.booking.vt_ref).toBeNull()
    expect(x.booking.route_id).toBe('route-default')
    expect(x.warnings.join('|')).toMatch(/over 6 months after the booking date/)
    expect(x.warnings.join('|')).toMatch(/Net price in file \(4000\) differs from price minus discount \(5000\)/)
    expect(x.notes.map((n) => n.body)).toContain('Imported accommodation requested: 4/6 MN')
  })

  it('marks a row without a readable start date as an error and keeps its text', () => {
    const x = by('A50000')
    expect(x.errors).toContain('Trip start date missing or unreadable')
    expect(rowStatus(x)).toBe('error')
    expect(x.notes.map((n) => n.body)).toContain('Imported trip start date: sometime in May')
  })

  it('maps every header and keeps unknown ones as legacy', () => {
    const t = Object.fromEntries(r.mapping.map((m) => [m.header, m.target]))
    expect(t['column 1']).toBe('docs_ready')
    expect(t['Dietery req']).toBe('dietary')
    expect(t['Dietary requirements / medical conditions']).toBe('dietary')
    expect(t['Margin']).toBe('legacy:Margin')
    expect(t['Total Sales Price AUD SE']).toBe('legacy:Total Sales Price AUD SE')
    expect(t['Notes']).toBe('notes')
  })

  it('needs a route when none can be found', () => {
    const x = parseImport(sample, { ...opts, routeId: null }).rows.find((y) => y.travellers[0].surname === 'Chen')!
    expect(x.errors).toContain('Route missing: choose a route for the file')
  })
})

describe('parseCsv', () => {
  it('handles quotes, commas and newlines inside fields', () => {
    expect(parseCsv('a,b\n"x, y","line1\nline2"\r\n"say ""hi""",\n')).toEqual([['a', 'b'], ['x, y', 'line1\nline2'], ['say "hi"', '']])
  })
})
