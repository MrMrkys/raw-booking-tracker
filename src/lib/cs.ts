export type CsKind = 'welcome' | 'thanks'
export type DueItem = { kind: CsKind; due: string; booking_id: string; traveller_id: string; first_name: string; surname: string; destination: string; trip_code: string | null; about: string }
export type CsTemplate = { id: string; kind: CsKind | 'recommendation' | 'other'; name: string; codes: string[]; words: string[]; route: string | null; town: string | null; subject: string | null; body: string; active: boolean }

export const CS_LABEL = { welcome: 'Welcome', thanks: 'Thank you', other: 'Other' } as const

/** What a recorded message is called: its own type when it is an "other" message. */
export const messageName = (m: { kind: keyof typeof CS_LABEL; type: string | null }) => (m.kind === 'other' && m.type) || CS_LABEL[m.kind]

/** Friday looks ahead to Sunday, so the weekend's letters are not missed. */
export function windowEnd(today: string): string {
  const d = new Date(`${today}T00:00:00Z`)
  if (d.getUTCDay() === 5) d.setUTCDate(d.getUTCDate() + 2)
  return d.toISOString().slice(0, 10)
}

export const itemKey = (i: Pick<DueItem, 'kind' | 'traveller_id'>) => `${i.kind}:${i.traveller_id}`

const KEY = /^(welcome|thanks):([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/
export function parseItemKey(v: string | undefined): { kind: CsKind; traveller_id: string } | null {
  const m = v ? KEY.exec(v) : null
  return m ? { kind: m[1] as CsKind, traveller_id: m[2] } : null
}

/** Letters of the item's kind: trip-code matches, else word matches, else general letters (no codes, no words). */
export function templatesFor(i: DueItem, all: CsTemplate[]): CsTemplate[] {
  const ofKind = all.filter((t) => t.active && t.kind === i.kind)
  const code = (i.trip_code ?? '').trim().toUpperCase()
  const tokens = (v: string) => v.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const about = tokens(i.about)
  const hasPhrase = (w: string) => {
    const p = tokens(w)
    return p.length > 0 && about.some((_, at) => p.every((x, k) => about[at + k] === x))
  }
  const byCode = ofKind.filter((t) => t.codes.some((c) => c.trim() && code.startsWith(c.trim().toUpperCase())))
  if (byCode.length) return byCode
  const byWord = ofKind.filter((t) => t.words.some(hasPhrase))
  if (byWord.length) return byWord
  return ofKind.filter((t) => !t.codes.length && !t.words.length)
}

function cleanFirst(name: string): string {
  const n = name.trim().replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, '').trim()
  return n && n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : n
}

/** Fills the client and agent first names; a blank name leaves its placeholder to be filled by hand. */
export function fillText(text: string, first: string, agent: string): { text: string; left: string[] } {
  const a = agent.trim().split(/\s+/)[0]
  const f = cleanFirst(first)
  let out = a ? text.replace(/\[\s*PI\s+Agent\s+First\s+Name\s*\]/gi, () => a) : text
  if (f) out = out.replace(/\[\s*(first\s*)?name\s*\]\]?/gi, () => f)
  return { text: out, left: out.match(/\[[^\]]+\]/g) ?? [] }
}

/** Alternative subject lines are separated by blank lines; a leading "Title:" label is dropped. */
export function subjectsOf(subject: string | null): string[] {
  return (subject ?? '').replace(/^\s*title:/i, '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)
}

/** The rows to store for these due items: name and date are copied, so the record outlives the booking. */
export function messageRows(items: DueItem[], state: 'sent' | 'skipped', reason: string | null) {
  return items.map((i) => ({ kind: i.kind, state, reason, booking_id: i.booking_id, traveller_id: i.traveller_id, client_name: `${i.first_name} ${i.surname}`.trim(), destination: i.destination, message_date: i.due }))
}

/** What to tell someone whose click lost to a colleague's. */
export function takenMessage(m: { state: 'sent' | 'skipped'; by: string; at: string } | null): string {
  if (!m) return 'This is no longer due'
  return m.state === 'sent' ? `Already sent by ${m.by}, ${m.at}` : `${m.by} marked this Do not send, ${m.at}`
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** An ilike pattern that finds this text anywhere. PostgREST reads * as % with no way to escape it, so * matches any one character. */
export const likeText = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '_')}%`

/** A PostgREST `or` filter: this text in any of these columns. */
export const orLike = (cols: string[], q: string) => { const v = `"${likeText(q).replace(/["\\]/g, '\\$&')}"`; return cols.map((c) => `${c}.ilike.${v}`).join(',') }

// Date.parse alone accepts 30 February, which the database refuses.
const isDay = (v: string) => /^[1-9]\d{3}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)

/** The page asked for, held between 1 and the last page. */
export const pageNumber = (v: string | undefined, total: number, size: number) =>
  Math.min(Math.max(1, Math.trunc(Number(v)) || 1), Math.max(1, Math.ceil(total / size)))

// ---------- CS desk rebuild ----------
export type DailyKind = CsKind | 'camino'
export type DailyStatus = 'todo' | 'done' | 'skip' | 'duplicate' | 'none' | 'unrecorded'
export type DailyRow = { src: 'raw' | 'sheet'; id: string; kind: DailyKind; due: string; client: string; first_name: string | null; tour: string | null; code: string | null; route: string | null; reference: string | null
  town: string | null; supplier: string | null; status: DailyStatus; person: string | null; notes: string | null; booking_id: string | null; message_id: string | null; about: string }
export const DAILY_LABEL: Record<DailyKind, string> = { welcome: 'Welcome', thanks: 'Thank you', camino: 'Camino' }
export const STATUS_LABEL: Record<DailyStatus, string> = { todo: 'To do', done: 'Done', skip: 'Do not send', duplicate: 'Duplicate', none: 'No recommendation', unrecorded: 'Not recorded' }
export const WORK_STATUS = { done: 'Done', in_progress: 'In progress', not_started: 'Not started' } as const

const noAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** The first word of a name in lower case without accents, or the whole name. */
export const firstWord = (name: string, whole = false) => { const s = noAccents(name).trim().replace(/\s+/g, ' '); return whole ? s : s.split(' ')[0] }

/** One town spelt several ways gives one key: accents, "de la", and Saint / St / San are ignored. */
export function townKey(town: string): string {
  return noAccents(town).replace(/\(.*?\)/g, ' ').replace(/\s+-\s+.*$/, ' ').replace(/\b(saint|st|san|santa)\b/g, 's').replace(/[^a-z ]/g, ' ')
    .split(/\s+/).filter((w) => w && !['de', 'del', 'la', 'las', 'los', 'el', 'do', 'da', 'dos', 'das', 'of', 'a'].includes(w)).join(' ')
}

/** Names one row of Daily tasks in a form or an address. */
export const dailyKey = (r: Pick<DailyRow, 'src' | 'kind' | 'id'>) => (r.src === 'sheet' ? `sheet:${r.id}` : `${r.kind}:${r.id}`)
export const sheetKey = (v: string | undefined) => (v?.startsWith('sheet:') && UUID.test(v.slice(6)) ? v.slice(6) : null)

/** The letters for a row of Daily tasks. */
export function lettersFor(r: DailyRow, all: CsTemplate[]): CsTemplate[] {
  if (r.kind === 'camino') return all.filter((t) => t.active && t.kind === 'recommendation' && !!t.town && townKey(t.town) === townKey(r.town ?? ''))
  return templatesFor({ kind: r.kind, trip_code: r.code, about: r.about } as DueItem, all)
}

/** Back-to-back nights of one booking are sent once: in each run of days, 1 goes with 2, 3 with 4. Gives each row's partner. */
export function pairNights<T extends Pick<DailyRow, 'id' | 'reference' | 'due' | 'status'>>(rows: T[]): Map<string, T> {
  const pairs = new Map<string, T>()
  const day = (d: string) => Date.parse(d) / 864e5
  for (const ref of new Set(rows.map((r) => r.reference))) {
    const days = new Map<string, T[]>()
    for (const r of rows) if (ref && r.reference === ref && !['duplicate', 'none'].includes(r.status)) days.set(r.due, [...(days.get(r.due) ?? []), r])
    const list = [...days.keys()].sort()
    for (let i = 0; i + 1 < list.length;) {
      if (day(list[i + 1]) - day(list[i]) !== 1) { i++; continue }
      const [a, b] = [days.get(list[i])!, days.get(list[i + 1])!]
      for (const r of a) pairs.set(r.id, b[0])
      for (const r of b) pairs.set(r.id, a[0])
      i += 2
    }
  }
  return pairs
}

// Guessed from the words in the task; the first match wins.
const TASK_TYPES: [string, RegExp][] = [
  ['Push notifications', /push notif|raw reco|thank you letter|welcome letter|cathedral closure|civil unrest|europe unrest|weather|windy|direct bags|congratulat|bicigrino/i],
  ['Meetings & coaching', /huddle|meeting|coaching|1[- ]on[- ]1|one[- ]on[- ]one|training|briefing|stand-?up|catch ?up|handover|webinar|\bcall\b/i],
  ['Reports & trackers', /report|tracker|\beow\b|\bweekly\b|dashboard|spreadsheet/i],
  ['Client emails & replies', /^(sent|replied|reply|forwarded|follow|responded|acknowledg|draft|emailed|sending|messag)|\bemails?\b|inbox|message to|whatsapp/i],
  ['Route research & app content', /travel app|\bpois?\b|validation|research|gateway|touchpoint|\btp\d?\b|reco|route|itinerar|content|layout|hotel|accommodation|esim|faq|day \d|extension|presentation|unique|way\b|trail|camino|japan|uk\b|norway|slovenia|dolomites|oslo|porto|barcelona|tour|experience|add ?on|restaurant|guide|kb\b|format/i],
  ['Bookings & CRM', /insightly|crm|merge|contact|invoice|booking|quote|payment|\bvt\b|ukc\d|ukw\d|ja\d|\d{4}\.\d{2}\.\d{2}/i],
]
export const taskType = (task: string) => TASK_TYPES.find(([, re]) => re.test(task))?.[0] ?? 'Other'

/** An address's filters: blank, malformed and unlisted values are left out. `rules` says what each may hold. */
export function readFilters(sp: Record<string, string | string[] | undefined>, rules: Record<string, 'text' | 'day' | readonly string[]>): Record<string, string> {
  return Object.fromEntries(Object.entries(rules).flatMap(([k, rule]) => {
    const raw = sp[k], v = typeof raw === 'string' ? raw.trim() : ''
    return v && (rule === 'text' || (rule === 'day' ? isDay(v) : rule.includes(v))) ? [[k, v]] : []
  }))
}

/** The quick date ranges on Daily productivity. Each ends on a day that has started. */
export function workPeriods(today: string): { label: string; from: string; to: string }[] {
  const ago = (n: number) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10)
  return [{ label: 'Today', from: today, to: today }, { label: 'Yesterday', from: ago(1), to: ago(1) }, { label: 'Last 7 days', from: ago(6), to: today }, { label: 'This month', from: `${today.slice(0, 8)}01`, to: today }]
}

/** The first and last day of this or last month; null means all time. */
export function period(p: string, today: string): { from: string; to: string } | null {
  if (p === 'all') return null
  const [y, m] = today.split('-').map(Number), shift = p === 'last' ? -1 : 0
  const at = (mm: number, d: number) => new Date(Date.UTC(y, mm, d)).toISOString().slice(0, 10)
  return { from: at(m - 1 + shift, 1), to: at(m + shift, 0) }
}
