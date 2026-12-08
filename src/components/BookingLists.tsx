'use client'
import { useRef, useState } from 'react'

/** Filter chips over a list (Notes by category, History by who made the change). */
function Chips({ options, value, onChange, label }: { options: [string, string, number][]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(([k, v, n]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`chip min-h-11 md:min-h-8 !px-3 !text-sm cursor-pointer ${value === k ? 'chip-accent' : 'hover:text-ink'}`}>
          {v}<span className="ml-1.5 tabular-nums opacity-70">{n}</span>
        </button>
      ))}
    </div>
  )
}

export type NoteItem = { id: string; category: string; categoryLabel: string; body: string; meta: string }

/** Notes, newest first, with a category filter (spec 005 FR-013). */
export function NotesList({ notes, categories }: { notes: NoteItem[]; categories: [string, string][] }) {
  const [cat, setCat] = useState('all')
  const opts: [string, string, number][] = [['all', 'All', notes.length], ...categories.map(([k, v]) => [k, v, notes.filter((n) => n.category === k).length] as [string, string, number]).filter((o) => o[2] > 0)]
  const shown = cat === 'all' ? notes : notes.filter((n) => n.category === cat)
  return (
    <div className="grid gap-3">
      {notes.length > 0 && opts.length > 2 && <Chips label="Show notes" options={opts} value={cat} onChange={setCat} />}
      <ul className="grid gap-3">
        {shown.map((n) => (
          <li key={n.id} className="border-l-2 border-line pl-3">
            <p className="text-xs text-muted"><span className="font-medium text-ink">{n.categoryLabel}</span> · {n.meta}</p>
            <p className="whitespace-pre-wrap break-words">{n.body}</p>
          </li>
        ))}
        {!notes.length && <li className="text-muted">No notes yet.</li>}
      </ul>
    </div>
  )
}

export type HistItem = { id: number; when: string; who: string; text: string; source: 'app' | 'insightly' }
const PAGE = 25

/** Change history in plain sentences, with a filter by who made the change and paging (spec 005 FR-014). */
export function HistoryList({ rows }: { rows: HistItem[] }) {
  const [src, setSrc] = useState('all')
  const [count, setCount] = useState(PAGE)
  const shown = src === 'all' ? rows : rows.filter((r) => r.source === src)
  const opts: [string, string, number][] = [['all', 'All', rows.length], ['app', 'Staff', rows.filter((r) => r.source === 'app').length], ['insightly', 'Insightly', rows.filter((r) => r.source === 'insightly').length]]
  return (
    <div className="grid gap-3">
      {rows.length > 0 && opts[2][2] > 0 && <Chips label="Show changes by" options={opts} value={src} onChange={(v) => { setSrc(v); setCount(PAGE) }} />}
      <ul className="grid text-sm">
        {shown.slice(0, count).map((h) => (
          <li key={h.id} className="grid sm:grid-cols-[11rem_1fr] gap-x-4 py-2 border-t border-line first:border-t-0">
            <span className="text-muted text-xs sm:text-sm tabular-nums">{h.when}</span>
            <span className="break-words">{h.text}<span className="text-muted"> · {h.source === 'insightly' ? <span className="badge-insightly !ml-0">Insightly</span> : h.who}</span></span>
          </li>
        ))}
        {!shown.length && <li className="text-muted">No changes recorded.</li>}
      </ul>
      {shown.length > count && <div><button type="button" onClick={() => setCount(count + PAGE)} className="btn">Show {Math.min(PAGE, shown.length - count)} more</button></div>}
    </div>
  )
}

/** The status with a Change button that opens a pop-up (spec 005 FR-014). */
export function StatusBox({ status, label, options, needsReason, action, locked }: {
  status: string
  label: string
  options: [string, string][]
  needsReason: string[]
  action: (fd: FormData) => void | Promise<void>
  /** Set when the status follows Insightly and this person cannot change it. */
  locked?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [pick, setPick] = useState(status)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm">Status <span className={`chip ml-1 ${status === 'won' ? 'chip-ok' : ''}`}>{label}</span></p>
      {locked ? <p className="text-xs text-muted">{locked}</p>
        : <button type="button" className="btn" onClick={() => { setPick(status); ref.current?.showModal() }}>Change status</button>}
      <dialog ref={ref} aria-label="Change status" className="modal" onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
        <form action={action} className="grid gap-4 p-6">
          <h2 className="text-lg font-semibold">Change status</h2>
          <div><label className="label" htmlFor="status">New status</label>
            <select id="status" name="status" value={pick} onChange={(e) => setPick(e.target.value)} className="input">
              {options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></div>
          {needsReason.includes(pick) && (
            <div><label className="label" htmlFor="reason">Why? (kept as a note)</label><textarea id="reason" name="reason" required rows={3} className="input" /></div>
          )}
          {pick === 'won' && <p className="text-sm text-muted">WON needs the deposit date on the Booking details tab.</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => ref.current?.close()}>Cancel</button>
            <button className="btn btn-primary" disabled={pick === status}>Change status</button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
