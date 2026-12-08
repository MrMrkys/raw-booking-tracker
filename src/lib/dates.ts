import { DATE_LABEL } from './domain'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = (n: number) => String(n).padStart(2, '0')

function make(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d))
  const ok = t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
  return ok ? `${y}-${pad(m)}-${pad(d)}` : null
}
const year = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s))
const monthIndex = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1

export type ParsedDate = { date: string | null; text?: string; inferredYear?: boolean }

/** Day-first (Australian) reading of a spreadsheet cell. Unreadable text is returned in `text`, never dropped. */
export function parseDate(v: unknown, opts: { defaultYear?: number | null } = {}): ParsedDate {
  if (v == null || v === '') return { date: null }
  // read-excel-file returns real dates at UTC midnight in every time zone
  if (v instanceof Date) return Number.isNaN(+v) ? { date: null, text: String(v) } : { date: v.toISOString().slice(0, 10) }
  if (typeof v === 'number') {
    if (v > 20000 && v < 80000) return { date: new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10) }
    return { date: null, text: String(v) }
  }
  const s = String(v).trim()
  if (!s) return { date: null }
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (m) {
    const d = make(+m[1], +m[2], +m[3])
    return d ? { date: d } : { date: null, text: s }
  }
  m = /^(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{2}|\d{4}))?$/.exec(s)
  if (m) {
    const y = m[3] ? year(m[3]) : opts.defaultYear
    const d = y ? make(y, +m[2], +m[1]) : null
    return d ? { date: d, inferredYear: !m[3] } : { date: null, text: s }
  }
  m = /^(\d{1,2})\s*([A-Za-z]{3,9})\.?(?:\s*,?\s*(\d{2}|\d{4}))?$/.exec(s)
  if (m && monthIndex(m[2])) {
    const y = m[3] ? year(m[3]) : opts.defaultYear
    const d = y ? make(y, monthIndex(m[2]), +m[1]) : null
    return d ? { date: d, inferredYear: !m[3] } : { date: null, text: s }
  }
  return { date: null, text: s }
}

/** First date inside free text such as "06/11 MN" or "14JUL | NB Add on". */
export function findDateInText(text: string, defaultYear: number): string | null {
  const num = /(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}|\d{2}))?(?!\d)/.exec(text)
  const named = /(?<!\d)(\d{1,2})\s*([A-Za-z]{3,9})\.?(?:\s*(\d{4}|\d{2})(?!\d))?/g
  let best: { at: number; date: string | null } | null = num
    ? { at: num.index, date: make(num[3] ? year(num[3]) : defaultYear, +num[2], +num[1]) }
    : null
  for (const m of text.matchAll(named)) {
    const mi = monthIndex(m[2])
    if (!mi || !MONTHS.includes(m[2].slice(0, 3).toLowerCase())) continue
    const date = make(m[3] ? year(m[3]) : defaultYear, mi, +m[1])
    if (date && (!best || !best.date || m.index < best.at)) best = { at: m.index, date }
    break
  }
  return best?.date ?? null
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5)

/** Inclusive trip length in days; null when a date is missing or the end is before the start. */
export function tripDays(start: string | null | undefined, end: string | null | undefined): number | null {
  if (!start || !end) return null
  const n = daysBetween(start, end) + 1
  return n >= 1 ? n : null
}

type D = Partial<Record<string, string | null | undefined>>

/** FR-022: combinations that cannot be true. `skip` leaves out a pair the person cannot change (both fields locked). */
export function validateDates(b: D, skip?: (a: string, z: string) => boolean): string[] {
  const out: string[] = []
  const before = (a: string, z: string) => {
    if (b[a] && b[z] && b[a]! < b[z]! && !skip?.(a, z)) out.push(`${DATE_LABEL[a]} is before ${DATE_LABEL[z].toLowerCase()}`)
  }
  before('deposit_paid', 'date_booked')
  before('paid_in_full', 'date_booked')
  before('paid_in_full', 'deposit_paid')
  before('welcome_letter_sent', 'date_booked')
  before('trip_start_date', 'date_booked')
  before('trip_start_date', 'date_leaving_aus')
  before('trip_end_date', 'trip_start_date')
  return out
}

/** FR-093: dates that are possible but probably typed wrong (for example the wrong year). */
export function suspiciousDates(b: D): string[] {
  const out: string[] = []
  for (const k of ['welcome_letter_sent', 'deposit_paid', 'paid_in_full', 'pack_mailed', 'app_pdf_sent', 'accommodation_requested']) {
    if (!b[k]) continue
    if (b.date_booked && daysBetween(b.date_booked, b[k]!) > 180) out.push(`${DATE_LABEL[k]} is over 6 months after the booking date`)
    else if (b.trip_start_date && b[k]! > b.trip_start_date) out.push(`${DATE_LABEL[k]} is after the trip start`)
  }
  return out
}
