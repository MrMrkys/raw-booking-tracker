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

// Date.parse alone accepts 30 February, which the database refuses.
const isDay = (v: string) => /^[1-9]\d{3}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)

/** The Sent tab's filters in an address; anything blank, malformed or unknown is left out. */
export function sentFilters(sp: Record<string, string | string[] | undefined>, userIds: string[]): Record<string, string> {
  const valid: Record<string, (v: string) => boolean> = {
    q: (v) => v !== '', kind: (v) => Object.hasOwn(CS_LABEL, v), who: (v) => userIds.includes(v),
    from: isDay, to: isDay, reply: (v) => v === 'yes' || v === 'no',
  }
  return Object.fromEntries(Object.entries(valid).flatMap(([k, ok]) => {
    const v = sp[k]
    return typeof v === 'string' && ok(v.trim()) ? [[k, v.trim()]] : []
  }))
}

/** The page asked for, held between 1 and the last page. */
export const pageNumber = (v: string | undefined, total: number, size: number) =>
  Math.min(Math.max(1, Math.trunc(Number(v)) || 1), Math.max(1, Math.ceil(total / size)))
