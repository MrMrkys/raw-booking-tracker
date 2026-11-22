import { findDateInText, parseDate, suspiciousDates, validateDates } from '../dates'
import { parseMargin, parseMoney } from '../numbers'

export type Cell = string | number | boolean | Date | null | undefined

export type ImportOptions = {
  routeId: string | null
  routes: { id: string; code_prefix: string | null }[]
  users: { id: string; display_name: string }[]
  defaultYear: number | null // year for dates typed without one, e.g. "25 Apr"
  logYear: number // year for "06/11 MN" style log entries
  headerRow?: number // 0-based, default 0
}

export type ImportRow = {
  rows: number[] // spreadsheet row numbers (1-based)
  booking: Record<string, unknown>
  travellers: { first_name: string; surname: string; is_lead: boolean; room_type: string | null; dietary_medical: string | null; bike_height: string | null; position: number }[]
  checklist: { item: string; status: 'not_done' | 'done' | 'not_applicable'; note: string | null }[]
  notes: { category: string; body: string }[]
  logs: { kind: 'ops' | 'manila'; entry_date: string; type: string | null; body: string }[]
  addons: { name: string; state: 'requested' | 'confirmed' }[]
  errors: string[]
  warnings: string[]
  duplicate?: boolean
}

export type ImportResult = {
  rows: ImportRow[]
  skipped: { row: number; reason: string }[]
  mapping: { header: string; target: string }[]
}

// normalised header -> target field. Anything not listed is kept as legacy data (FR-096).
const ALIASES: Record<string, string> = {
  'docs ready': 'docs_ready', doc: 'docs_ready', docs: 'docs_ready',
  app: 'app_created', transfers: 'transfers_booked', bags: 'bags_booked',
  'dietery req': 'dietary', 'dietary requirements': 'dietary', 'dietary requirements medical conditions': 'dietary',
  'medical and dietary requirements': 'dietary',
  'on trail issues': 'on_trail', 'ops staff': 'ops_log', 'special requests': 'special_requests',
  'bookings reassigned to': 'reassigned_to',
  'vt reference': 'vt_ref', 'vt app ref': 'vt_ref', 'trip code': 'trip_code',
  ta: 'travel_agent_name', 'travel agent name': 'travel_agent_name', 'travel agent': 'travel_agent_name',
  'client name': 'first_name', name: 'first_name', 'client surname': 'surname', surname: 'surname',
  'trip start date': 'trip_start_date', 'start date': 'trip_start_date',
  'trip description': 'trip_description', trip: 'trip_description',
  'date booked': 'date_booked',
  'client expectations': 'client_expectations', 'client profile expectations': 'client_expectations',
  'client expectations notes': 'client_expectations',
  'date welcome letter sent': 'welcome_letter_sent', 'date dep paid': 'deposit_paid',
  'sale price pp': 'price_pp', discount: 'discount_pp', 'sale price pp less dis': 'net_check',
  'margin at sell before dis': 'margin_before_dis', 'margin at sell after dis': 'margin_after_dis',
  'date requested': 'accommodation_requested', 'date req': 'accommodation_requested',
  'margin at confirmation': 'margin_at_confirmation', 'margin at confirmation dis': 'margin_at_confirmation',
  'margin at booked': 'margin_at_booked',
  'date paid in full': 'paid_in_full', 'date pack mailed': 'pack_mailed', 'date app pdf sent': 'app_pdf_sent',
  'date leaving aust if early': 'date_leaving_aus',
  'height for bike trips': 'bike_height',
  'pi contact y n': 'pi_may_contact',
  'pi contacted re insurance address contact details': 'pi_contacted',
  'pi add ons requested': 'addon_requested', 'pi add ons confirmed': 'addon_confirmed',
  'additional pi follow up': 'manila_followup',
  'date entered in gt': 'date_entered_in_group',
  notes: 'notes',
}
const MULTI = new Set(['dietary', 'travel_agent_name', 'accommodation_requested']) // several source columns feed one field (first non-empty wins)
const DATE_TARGETS = ['date_booked', 'welcome_letter_sent', 'deposit_paid', 'paid_in_full', 'pack_mailed', 'app_pdf_sent',
  'date_leaving_aus', 'accommodation_requested', 'date_entered_in_group']
const MARGIN_TARGETS = ['margin_before_dis', 'margin_after_dis', 'margin_at_confirmation', 'margin_at_booked']
const CHECK_TARGETS = ['docs_ready', 'app_created', 'transfers_booked', 'bags_booked'] as const

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const DITTO = /^["“”〃'’]$/
const PLACEHOLDER = /^(tbd|tba|pending|n\/?a|na|-+|\?+)$/i
const YES = /^(y|yes|x|true|done|ok|✓|✔)$/i
const NO_NEED = /^(n\/?a|not required|none)$/i

export function text(v: Cell): string {
  if (v == null) return ''
  return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim()
}

/** Two refs in one cell ("A36907/ A36908") split; a single ref with slashes ("ITI/09360/A34788") does not. */
export function splitRefs(s: string): string[] {
  const parts = /\s[/,&+]|[/,&+]\s|,|&/.test(s) ? s.split(/\s*[/,&+]\s*/) : [s]
  return parts.map((p) => p.trim()).filter((p) => p && !PLACEHOLDER.test(p))
}

const distinct = (xs: string[]) => [...new Set(xs.filter(Boolean))]

export function parseImport(grid: Cell[][], opts: ImportOptions): ImportResult {
  const hr = opts.headerRow ?? 0
  const header = grid[hr] ?? []
  const seen = new Set<string>()
  const cols = header.map((h, i) => {
    const raw = text(h)
    const n = norm(raw)
    let target = ALIASES[n] ?? (i === 0 && ['', 'm', 's'].includes(n) ? 'docs_ready' : undefined)
    const label = raw || `column ${i + 1}`
    if (!target || (seen.has(target) && !MULTI.has(target))) target = 'legacy:' + label
    seen.add(target)
    return { index: i, header: label, target }
  })
  const result: ImportResult = { rows: [], skipped: [], mapping: cols.map(({ header: h, target }) => ({ header: h, target })) }

  // 1. read rows, filling ditto marks from the row above (one VT ref spans several traveller rows)
  type R = { no: number; cells: Cell[] }
  const data: R[] = []
  let last: Cell[] = []
  grid.slice(hr + 1).forEach((raw, k) => {
    const cells = cols.map((c) => {
      const v = raw[c.index]
      return typeof v === 'string' && DITTO.test(v.trim()) ? last[c.index] ?? null : v ?? null
    })
    last = cells
    if (cells.some((v) => text(v))) data.push({ no: hr + 2 + k, cells })
  })
  const vals = (r: R, target: string) => cols.filter((c) => c.target === target).map((c) => r.cells[c.index])
  const one = (r: R, target: string) => text(vals(r, target).find((v) => text(v)))

  // 2. keep only booking rows, group them by VT reference
  const groups = new Map<string, R[]>()
  for (const r of data) {
    if (!one(r, 'first_name') && !one(r, 'surname')) {
      result.skipped.push({ row: r.no, reason: 'No traveller name (notes or reference text)' })
      continue
    }
    const refs = splitRefs(one(r, 'vt_ref'))
    if (!refs.length && !one(r, 'trip_start_date')) {
      result.skipped.push({ row: r.no, reason: 'No VT reference or trip start date' })
      continue
    }
    const key = refs.length ? refs[0].toUpperCase().replace(/\s+/g, '') : 'row:' + r.no
    groups.set(key, [...(groups.get(key) ?? []), r])
  }

  // 3. build one booking per group
  for (const rs of groups.values()) {
    const row: ImportRow = { rows: rs.map((r) => r.no), booking: {}, travellers: [], checklist: [], notes: [], logs: [], addons: [], errors: [], warnings: [] }
    const b = row.booking
    const legacy: Record<string, string> = {}
    const first = rs[0]
    const pick = (t: string) => rs.map((r) => one(r, t)).find(Boolean) ?? ''
    const note = (category: string, body: string) => body && row.notes.push({ category, body })

    const refs = splitRefs(pick('vt_ref'))
    b.vt_ref = refs[0] ?? null
    b.extra_vt_refs = refs.slice(1)
    b.trip_code = pick('trip_code') || null
    b.trip_description = pick('trip_description') || null
    b.travel_agent_name = pick('travel_agent_name') || null
    b.special_requests = distinct(rs.map((r) => one(r, 'special_requests'))).join('\n') || null
    b.client_expectations = distinct(rs.map((r) => one(r, 'client_expectations'))).join('\n') || null

    // route: trip-code prefix first, else the route chosen for the file
    const code = String(b.trip_code ?? '').toLowerCase()
    b.route_id = opts.routes.find((x) => x.code_prefix && code.startsWith(x.code_prefix.toLowerCase()))?.id ?? opts.routeId
    if (!b.route_id) row.errors.push('Route missing: choose a route for the file')

    // dates
    const codeYear = /_(\d{4})\.\d{2}\.\d{2}/.exec(String(b.trip_code ?? ''))?.[1]
    const yearHint = codeYear ? Number(codeYear) : opts.defaultYear
    const dateOf = (target: string) => {
      const raw = rs.flatMap((r) => vals(r, target)).find((v) => text(v))
      const p = parseDate(raw, { defaultYear: yearHint })
      if (p.text) note('general', `Imported ${target.replace(/_/g, ' ')}: ${p.text}`) // text in a date column
      return p
    }
    const start = dateOf('trip_start_date')
    b.trip_start_date = start.date
    if (!start.date) row.errors.push('Trip start date missing or unreadable')
    if (start.inferredYear) row.warnings.push(`Trip start year assumed to be ${yearHint}`)
    const codeDate = /_(\d{4})\.(\d{2})\.(\d{2})/.exec(String(b.trip_code ?? ''))
    if (start.date && codeDate && start.date !== `${codeDate[1]}-${codeDate[2]}-${codeDate[3]}`)
      row.warnings.push('Trip code date differs from trip start date') // FR-019
    for (const t of DATE_TARGETS) b[t] = dateOf(t).date
    const dateErrors = validateDates(b as Record<string, string | null>)
    row.warnings.push(...dateErrors, ...suspiciousDates(b as Record<string, string | null>))

    // money and margins
    for (const t of ['price_pp', 'discount_pp'] as const) {
      const p = parseMoney(pick(t) || null)
      b[t] = p.value
      if (p.text) note('finance', `Imported ${t.replace(/_/g, ' ')}: ${p.text}`)
    }
    for (const t of MARGIN_TARGETS) {
      const p = parseMargin(pick(t) || null)
      b[t] = p.value
      if (p.text) note('finance', `Imported ${t.replace(/_/g, ' ')}: ${p.text}`)
    }
    const netFile = parseMoney(pick('net_check') || null).value
    const price = b.price_pp as number | null
    if (netFile != null && price != null) {
      const calc = price - ((b.discount_pp as number | null) ?? 0)
      if (Math.abs(calc - netFile) > 0.5) row.warnings.push(`Net price in file (${netFile}) differs from price minus discount (${calc})`) // FR-097
    }

    // Manila (PI)
    const mc = pick('pi_may_contact')
    b.may_contact = YES.test(mc) ? 'yes' : /^(n|no)$/i.test(mc) ? 'no' : 'unrecorded'
    if (mc && b.may_contact === 'unrecorded') legacy['PI Contact Y/N'] = mc
    b.manila_followup = distinct(rs.map((r) => one(r, 'manila_followup'))).join('\n') || null
    for (const t of distinct(rs.map((r) => one(r, 'pi_contacted')))) {
      if (/^(y|yes|n|no)$/i.test(t)) legacy['PI Contacted'] = t
      else row.logs.push({ kind: 'manila', entry_date: findDateInText(t, opts.logYear) ?? `${opts.logYear}-01-01`, type: /add[\s-]?on/i.test(t) ? 'addon_followup' : 'insurance_address', body: t })
    }
    for (const [t, state] of [['addon_requested', 'requested'], ['addon_confirmed', 'confirmed']] as const)
      for (const name of distinct(rs.map((r) => one(r, t)))) row.addons.push({ name, state })

    // Ops log, on-trail issues, notes
    for (const t of distinct(rs.map((r) => one(r, 'ops_log'))))
      row.logs.push({ kind: 'ops', entry_date: findDateInText(t, opts.logYear) ?? `${opts.logYear}-01-01`, type: null, body: t })
    for (const t of distinct(rs.map((r) => one(r, 'on_trail')))) note('on_trail', t)
    for (const t of distinct(rs.map((r) => one(r, 'notes')))) note('general', t)

    // checklist: free text becomes a note, status stays Not done unless clearly yes or not applicable
    for (const item of CHECK_TARGETS) {
      const t = pick(item)
      if (!t) continue
      row.checklist.push({ item, status: YES.test(t) ? 'done' : NO_NEED.test(t) ? 'not_applicable' : 'not_done', note: YES.test(t) ? null : t })
    }
    if (row.checklist.some((c) => c.note)) row.warnings.push('Checklist text imported as notes with status Not done: review')

    // sales agent when the file says the booking was reassigned
    const to = pick('reassigned_to').toLowerCase()
    if (to) {
      const u = opts.users.find((x) => x.display_name.toLowerCase() === to || x.display_name.toLowerCase().startsWith(to + ' '))
      if (u) b.sales_agent_id = u.id
      else { legacy['Bookings reassigned to'] = pick('reassigned_to'); row.warnings.push(`Reassigned-to "${pick('reassigned_to')}" matches no user, kept as legacy data`) }
    }

    // travellers
    const desc = String(b.trip_description ?? '')
    const single = /\bsingle\b/i.test(desc), shared = /\b(double|twin)\b/i.test(desc)
    const room = single !== shared ? (single ? 'single' : 'double_twin') : null
    rs.forEach((r, i) => {
      const dietary = distinct(vals(r, 'dietary').map(text)).join(' | ')
      row.travellers.push({
        first_name: one(r, 'first_name') || '-', surname: one(r, 'surname') || '-', is_lead: i === 0, room_type: room,
        dietary_medical: dietary || null, bike_height: one(r, 'bike_height') || null, position: i,
      })
    })
    if (distinct(rs.map((r) => one(r, 'trip_start_date'))).length > 1) row.warnings.push('Rows share a VT reference but have different trip start dates')

    // everything unmapped is preserved
    for (const c of cols.filter((c) => c.target.startsWith('legacy:'))) {
      const v = rs.map((r) => text(r.cells[c.index])).find(Boolean)
      if (v) legacy[c.target.slice(7)] = v
    }
    b.legacy = legacy
    result.rows.push(row)
  }
  return result
}

export const rowStatus = (r: ImportRow): 'valid' | 'warning' | 'error' => (r.errors.length ? 'error' : r.warnings.length ? 'warning' : 'valid')
