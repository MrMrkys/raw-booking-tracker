import { plural } from './format'

/** Adds up the rows that the cs_report database function returns. shortcut: totals are added here, not in SQL; move them there past about 20,000 rows. */
export type Tone = 'accent' | 'gold' | 'mid' | 'warn' | 'dim' | 'quiet'
export type Chart = { title: string; time?: boolean; series: { name: string; tone: Tone }[]; rows: { label: string; values: number[]; note?: string }[]; note?: string }
export type Report = { numbers: { label: string; value: string; sub: string }[]; charts: Chart[] }
export type By = 'day' | 'week' | 'month'

export type LogRow = [sent_on: string, reference: string, person: string | null, route: string | null, type: string | null, replied: boolean]
export type TriageRow = [raised_on: string | null, reference: string, assigned_to: string | null, route: string | null, priority: number | null, open: boolean]
export type WorkRow = [day: string, hour: number, person: string, type: string | null, status: string]
export type SendRow = [due: string, person: string | null, route: string | null, status: string]

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MIX: Tone[] = ['accent', 'gold', 'mid']
const n = (v: number) => v.toLocaleString('en-AU')
const pct = (a: number, b: number) => (b ? `${a < b ? Math.min(99, Math.round((a / b) * 100)) : 100}%` : '0%') // never 100% while some are left
const utc = (d: string) => new Date(`${d}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const weekday = (d: string) => (utc(d).getUTCDay() + 6) % 7
const daysApart = (a: string, b: string) => Math.round((+utc(b) - +utc(a)) / 864e5)
const distinct = <T,>(v: T[]) => [...new Set(v)]
/** Names with their counts, most first. */
const tally = (v: string[]) => Object.entries(v.reduce<Record<string, number>>((a, k) => ({ ...a, [k]: (Object.hasOwn(a, k) ? a[k] : 0) + 1 }), {})).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
const one = (name: string): Chart['series'] => [{ name, tone: 'accent' }]
const num = (label: string, value: number | string, sub = '') => ({ label, value: typeof value === 'number' ? n(value) : value, sub })

const bars = (title: string, v: string[], what: string): Chart => ({ title, series: one(what), rows: tally(v).map(([label, c]) => ({ label, values: [c], note: pct(c, v.length) })) })
/** Bars split into parts, for example sent and to do. */
const split = <T,>(title: string, rows: T[], label: (r: T) => string, part: (r: T) => string, series: Chart['series']): Chart => ({
  title, series, rows: tally(rows.map(label)).map(([l]) => ({ label: l, values: series.map((s) => rows.filter((r) => label(r) === l && part(r) === s.name).length) })) })

const start = (d: string, by: By) => (by === 'month' ? `${d.slice(0, 7)}-01` : by === 'week' ? iso(new Date(+utc(d) - weekday(d) * 864e5)) : d)
const next = (d: string, by: By) => { const x = utc(d); if (by === 'month') x.setUTCMonth(x.getUTCMonth() + 1); else x.setUTCDate(x.getUTCDate() + (by === 'week' ? 7 : 1)); return iso(x) }
const dayLabel = (d: string, by: By) => (by === 'month' ? `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`)

/** A column per day, week or month, with the empty ones in between. */
export function overTime(title: string, points: [string, string][], series: Chart['series'], by: By): Chart {
  const at = points.map(([d]) => start(d, by)).sort()
  const rows: Chart['rows'] = []
  const counts = new Map<string, number>()
  for (const [d, s] of points) { const k = `${start(d, by)} ${s}`; counts.set(k, (counts.get(k) ?? 0) + 1) }
  for (let d = at[0]; d && d <= at.at(-1)!; d = next(d, by)) rows.push({ label: dayLabel(d, by), values: series.map((s) => counts.get(`${d} ${s.name}`) ?? 0) })
  return { title, time: true, series, rows }
}
/** The three most common names keep their own colour; the rest are Other. */
const top3 = (v: string[]) => {
  const names = tally(v.filter((x) => x !== 'Other')).slice(0, 3).map(([k]) => k)
  const of = (k: string) => (names.includes(k) ? k : 'Other')
  return { of, series: [...names.map((name, i) => ({ name, tone: MIX[i] })), ...(v.some((x) => !names.includes(x)) ? [{ name: 'Other', tone: 'quiet' as Tone }] : [])] }
}
const weekdays = (title: string, days: string[], per: string, average: boolean): Chart => ({ title, time: true, series: one(per), rows: WEEKDAYS.map((label, w) => {
  const on = days.filter((d) => weekday(d) === w), active = distinct(on).length
  return { label, values: [average ? Math.round((on.length / (active || 1)) * 10) / 10 : on.length] }
}) })
const perDay = (total: number, days: number) => num('Average per active day', days ? (total / days).toFixed(1) : '0', plural(days, 'active day'))
const bookingOf = (ref: string) => /A\d{4,}/i.exec(ref)?.[0].toUpperCase() ?? ref.toLowerCase()

export function logReport(rows: LogRow[], by: By): Report {
  const type = (r: LogRow) => r[4] || 'Unspecified'
  const types = tally(rows.map(type)), replied = rows.filter((r) => r[5]).length, t = top3(rows.map(type))
  return {
    numbers: [num('Notifications sent', rows.length), num('Unique bookings', distinct(rows.map((r) => bookingOf(r[1]))).length, 'by booking code'), perDay(rows.length, distinct(rows.map((r) => r[0])).length),
      num('Client replies', replied, `${pct(replied, rows.length)} reply rate`), num('Top type', types[0]?.[0] ?? 'None', types[0] ? `${n(types[0][1])} sent (${pct(types[0][1], rows.length)})` : '')],
    charts: [overTime('Notifications over time', rows.map((r) => [r[0], t.of(type(r))]), t.series, by), bars('Notification types', rows.map(type), 'Sent'),
      bars('By person', rows.map((r) => r[2] || 'No owner'), 'Sent'), bars('By route', rows.map((r) => r[3] || 'No route'), 'Sent'),
      { title: 'Reply rate by type', series: one('Reply rate, %'), rows: types.map(([label, c]) => { const y = rows.filter((r) => type(r) === label && r[5]).length; return { label, values: [Math.round((y / c) * 100)], note: `${n(y)} of ${n(c)}` } }) },
      weekdays('Busiest days of the week', rows.map((r) => r[0]), 'Sent', false)],
  }
}

export function triageReport(rows: TriageRow[], by: By, today: string): Report {
  const open = rows.filter((r) => r[5]), p1 = rows.filter((r) => r[4] === 1), done = rows.length - open.length
  const oldest = open.filter((r) => r[0]).sort((a, b) => a[0]!.localeCompare(b[0]!))[0]
  const series: Chart['series'] = [{ name: 'Open', tone: 'warn' }, { name: 'Resolved', tone: 'accent' }], state = (r: TriageRow) => (r[5] ? 'Open' : 'Resolved')
  return {
    numbers: [num('Issues escalated', rows.length, plural(distinct(rows.map((r) => bookingOf(r[1]))).length, 'booking')), num('Open', open.length, `${pct(open.length, rows.length)} of issues`), num('Resolved', done, `${pct(done, rows.length)} of issues`),
      num('Priority 1', p1.length, `${n(p1.filter((r) => r[5]).length)} still open`), num('Oldest open', oldest ? plural(daysApart(oldest[0]!, today), 'day') : 'None', oldest?.[1] ?? 'nothing open')],
    charts: [overTime('Issues over time', rows.flatMap((r): [string, string][] => (r[0] ? [[r[0], state(r)]] : [])), series, by), split('By route', rows, (r) => r[3] || 'No route', state, series),
      split('By priority', rows, (r) => (r[4] ? `Priority ${r[4]}` : 'Not set'), state, series), split('Who is handling them', rows, (r) => r[2] || 'Not assigned', state, series)],
  }
}

export function workReport(rows: WorkRow[], by: By): Report {
  const done = rows.filter((r) => r[4] === 'done').length, people = tally(rows.map((r) => r[2])), days = distinct(rows.map((r) => r[0])).length, p = top3(rows.map((r) => r[2])), t = top3(rows.map((r) => r[3] || 'Other'))
  const hours = rows.map((r) => r[1]), first = Math.min(...hours), last = Math.max(...hours)
  return {
    numbers: [num('Tasks logged', rows.length), num('Completed', done, `${pct(done, rows.length)} of tasks`), num('Not done', rows.length - done), perDay(rows.length, days), num('Most logged', people[0]?.[0] ?? 'None', people[0] ? `${n(people[0][1])} tasks (${pct(people[0][1], rows.length)})` : '')],
    charts: [overTime('Tasks over time', rows.map((r) => [r[0], p.of(r[2])]), p.series, by), bars('By person', rows.map((r) => r[2]), 'Tasks'), bars('What the team works on', rows.map((r) => r[3] || 'Other'), 'Tasks'),
      split('Task types by person', rows, (r) => r[2], (r) => t.of(r[3] || 'Other'), t.series),
      { title: 'Hour of day (Manila)', time: true, series: one('Tasks'), rows: rows.length ? Array.from({ length: last - first + 1 }, (_, i) => ({ label: `${String(first + i).padStart(2, '0')}:00`, values: [hours.filter((h) => h === first + i).length] })) : [] },
      weekdays('Average tasks per day, by weekday', rows.map((r) => r[0]), 'Average', true)],
  }
}

export const SEND_LABEL: Record<string, string> = { todo: 'To do', done: 'Sent', skip: 'Do not send', unrecorded: 'Not recorded' }
export function sendReport(rows: SendRow[], by: By, today: string): Report {
  const series: Chart['series'] = [{ name: 'Sent', tone: 'accent' }, { name: 'To do', tone: 'warn' }, { name: 'Not recorded', tone: 'quiet' }, { name: 'Do not send', tone: 'dim' }]
  const state = (r: SendRow) => SEND_LABEL[r[3]] ?? r[3], count = (s: string) => rows.filter((r) => r[3] === s).length
  const sent = rows.filter((r) => r[3] === 'done'), toSend = rows.length - count('skip'), late = rows.filter((r) => r[3] === 'todo' && r[0] < today).length, best = tally(sent.flatMap((r) => (r[1] ? [r[1]] : [])))
  return {
    numbers: [num('Clients', rows.length), num('Sent', sent.length, `${pct(sent.length, toSend)} of ${n(toSend)} to send`), num('To do', count('todo'), late ? `${n(late)} overdue` : 'none overdue'), num('Do not send', count('skip'), `${n(count('unrecorded'))} not recorded`),
      num('Most sent by', best[0]?.[0] ?? 'None', best[0] ? `${n(best[0][1])} sent` : '')],
    charts: [overTime('Clients by date', rows.map((r) => [r[0], state(r)]), series, by), bars('Status', rows.map(state), 'Clients'), bars('Sent by person', sent.map((r) => r[1] || 'No owner'), 'Sent'), split('By route', rows, (r) => r[2] || 'No route', state, series)],
  }
}
