import { createHash } from 'node:crypto'
import { firstWord, taskType, townKey, type CsTemplate } from './cs'

/** Reads the CS team's spreadsheet into rows for the cs_upload database function. Tabs and columns are found by their headings. */
export type Cell = string | number | boolean | Date | null | undefined
export type Sheet = { sheet: string; data: Cell[][] }
type Row = Record<string, string | number | null> & { source_key: string }
export type SheetRows = { cs_list: Row[]; cs_log: Row[]; cs_triage: Row[]; cs_work: Row[] }
export type Parsed = { rows: SheetRows; found: string[]; missing: string[]; unreadable: string[]; names: string[] }

const TABS = {
  'Notification log': ['date', 'itinerary', 'notif type'],
  Triage: ['date', 'vt reference', 'issue'],
  'Daily productivity': ['task', 'status', 'created time'],
  Welcome: ['opportunity: trip start date', 'opportunity name'],
  'Thank you': ['opportunity: return / end date', 'opportunity name'],
  Camino: ['ref', 'supplier destination', 'service date'],
} as const
type Tab = keyof typeof TABS

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const text = (v: Cell) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '')).replace(/\r\n?/g, '\n').trim()
const line = (v: Cell) => text(v).replace(/\s+/g, ' ')
const cut = (s: string, n: number) => s.slice(0, n).trim() || null

/** '01-Nov-26', '4 Sep 2026', '9th October' (the year given) or a real date cell. */
export function sheetDate(v: Cell, year?: string): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
  if (typeof v === 'number') return v > 30000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10) : null // an unformatted date cell
  const s = line(v)
  const m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3})[a-z]*\.?(?:[\s,-]+(\d{4}|\d{2}))?$/i.exec(s)
  const y = m ? (m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : year) : null
  const mon = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0
  const iso = /^\d{4}-\d\d-\d\d$/.test(s) ? s : m && mon && y ? `${y}-${String(mon).padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''
  const t = Date.parse(iso)
  return Number.isNaN(t) || !new Date(t).toISOString().startsWith(iso) ? null : iso
}

/** "JPK1 / 2026.11.01 / Cy Lee / Kumano" into its parts. */
export function opportunityParts(name: string): { code: string | null; client: string; tour: string | null } {
  const p = name.split('/').map((s) => s.trim())
  const alt = /^([A-Za-z0-9]+)\s*\/?\s*\d{4}\.\d{2}\.\d{2}\s*[-–/]\s*(.+?)\s+[-–]\s+(.+)$/.exec(name)
  if (p.length < 3) return alt ? { code: alt[1], client: alt[2], tour: alt[3] } : { code: null, client: name, tour: null }
  return { code: p[0] || null, client: p[2] || name, tour: p[3] && !/^[A-Z0-9]+_\d{4}\.\d{2}\.\d{2}$/i.test(p[3]) ? p[3] : null }
}

const ROUTES: [string, RegExp][] = [['Japan', /japan|nakasendo|kumano|michinoku|shimanami/i], ['Camino', /camino/i], ['Australia', /australia/i],
  ['UK', /\buk\b|united kingdom|england|scotland|wales|coast path/i], ['New Zealand', /new zealand/i]]
const routeGroup = (c: string) => ROUTES.find(([, re]) => re.test(c))?.[0] ?? c

const listStatus = (s: string, due: string, today: string) =>
  /^done/i.test(s) ? 'done' : /group/i.test(s) ? 'skip' : due < today ? 'unrecorded' : 'todo'

/** The RAW user a sheet name most likely means: the same name, or the only one whose first name starts the same way. */
export function suggestNames(names: string[], users: string[]): Record<string, string> {
  return Object.fromEntries(names.map((n) => {
    const f = firstWord(n)
    const same = users.filter((u) => firstWord(u, true) === firstWord(n, true))
    const close = f.length < 3 ? [] : users.filter((u) => firstWord(u).startsWith(f))
    return [n, same.length === 1 ? same[0] : close.length === 1 ? close[0] : n]
  }))
}

export function parseCsSheets(sheets: Sheet[], o: { today: string; templates: Pick<CsTemplate, 'kind' | 'town'>[]; names?: Record<string, string> }): Parsed {
  const out: Parsed = { rows: { cs_list: [], cs_log: [], cs_triage: [], cs_work: [] }, found: [], missing: [], unreadable: [], names: [] }
  const seen = new Map<string, number>()
  const add = (table: keyof SheetRows, id: (string | null)[], row: Record<string, string | number | null>) => {
    const hash = createHash('sha1').update(JSON.stringify(id)).digest('hex').slice(0, 20)
    const n = seen.get(table + hash) ?? 0
    seen.set(table + hash, n + 1)
    out.rows[table].push({ ...row, source_key: `${hash}:${n}` })
  }
  const person = (v: string) => {
    const n = cut(v, 100)
    if (n && !out.names.includes(n)) out.names.push(n)
    return n && cut(o.names?.[n] ?? n, 100)
  }
  const towns = new Set(o.templates.filter((t) => t.kind === 'recommendation' && t.town).map((t) => townKey(t.town!)))

  for (const tab of Object.keys(TABS) as Tab[]) {
    const need: readonly string[] = TABS[tab]
    let head: string[] = [], body: Cell[][] = [], at = 0
    for (const s of sheets) {
      at = s.data.slice(0, 30).findIndex((r) => { const h = r.map((c) => line(c).toLowerCase()); return need.every((x) => h.includes(x)) })
      if (at >= 0) { head = s.data[at].map((c) => line(c).toLowerCase()); body = s.data.slice(at + 1); break }
    }
    if (!head.length) { out.missing.push(tab); continue }
    out.found.push(tab)
    const year = body.flatMap((r) => r[head.indexOf('date')] instanceof Date ? [(r[head.indexOf('date')] as Date).toISOString().slice(0, 4)] : []).sort().at(-1)

    body.forEach((r, i) => {
      const cell = (...h: string[]) => { const c = h.map((x) => head.indexOf(x)).find((x) => x >= 0); return c === undefined ? null : r[c] }
      const bad = (why: string) => out.unreadable.push(`${tab}, row ${at + i + 2}: ${why}`)
      if (need.every((h) => !line(cell(h)))) return // an empty row
      switch (tab) {
        case 'Notification log': {
          const sent_on = sheetDate(cell('date')), reference = cut(line(cell('itinerary')), 300), type = cut(line(cell('notif type')), 100)
          if (!sent_on) return bad('no date')
          if (!reference) return bad('no itinerary')
          return add('cs_log', [sent_on, reference, type], { sent_on, reference, type, person: person(line(cell('owner'))), route: cut(line(cell('route')), 100), response: cut(text(cell('client response')), 5000) })
        }
        case 'Triage': {
          const raised_on = sheetDate(cell('date'), year), reference = cut(line(cell('vt reference')), 100), issue = cut(text(cell('issue')), 5000)
          if (!raised_on) return bad('no date')
          if (!reference || !issue) return bad('no reference or no issue')
          return add('cs_triage', [raised_on, reference, issue], { raised_on, reference, issue, priority: Number(/^[1-4]$/.exec(line(cell('priority')))?.[0]) || null, route: cut(line(cell('route')), 100),
            assigned_by: cut(line(cell('assigned by')), 100), assigned_to: cut(line(cell('assigned to')), 100), resolution: cut(text(cell('date resolved', 'resolution')), 5000) })
        }
        case 'Daily productivity': {
          const c = cell('created time'), day = sheetDate(c), task = cut(text(cell('task')), 2000), by = line(cell('created by')), s = line(cell('status'))
          if (!day) return bad('no created time')
          if (!task || !by) return bad('no task or no name')
          const logged_at = `${c instanceof Date ? c.toISOString().slice(0, 16) : `${day}T00:00`}:00+08:00` // the sheet holds Manila time
          return add('cs_work', [logged_at, by, task], { logged_at, task, person: person(by), type: taskType(task), status: /^(done|completed?)$/i.test(s) ? 'done' : /progress/i.test(s) ? 'in_progress' : 'not_started', notes: cut(text(cell('notes/remarks', 'notes / remarks', 'notes')), 5000) })
        }
        case 'Welcome': case 'Thank you': {
          const kind = tab === 'Welcome' ? 'welcome' : 'thanks', due = sheetDate(cell(need[0])), name = line(cell('opportunity name'))
          if (!due || !name) return bad('no date or no name')
          return add('cs_list', [kind, due, name], { kind, due, ...opportunityParts(name), route: routeGroup(line(cell('opportunity category'))) || 'Unknown', reference: cut(line(cell('vt ref')), 100),
            town: null, supplier: null, person: person(line(cell('owner'))), status: listStatus(line(cell('status')), due, o.today), notes: null })
        }
        case 'Camino': {
          const due = sheetDate(cell('service date')), reference = cut(line(cell('ref')), 100), town = cut(line(cell('supplier destination')), 200), supplier = cut(line(cell('supplier')), 200), s = line(cell('status')).toLowerCase()
          if (!due || !reference || !town) return bad('no reference, town or date')
          const status = s === 'done' ? 'done' : s === 'duplicate' ? 'duplicate' : !towns.has(townKey(town)) ? 'none' : due < o.today ? 'unrecorded' : 'todo'
          return add('cs_list', ['camino', due, reference, town, supplier], { kind: 'camino', due, reference, town, supplier, status, client: cut(line([cell('client name'), cell('client surname')].map(line).join(' ')), 200) ?? reference,
            tour: null, code: cut(line(cell('internal ref')), 100), route: cut(line(cell('department')), 100) ?? 'Camino', person: person(line(cell('owner'))), notes: cut(text(cell('notes')), 5000) })
        }
      }
    })
  }
  return out
}
