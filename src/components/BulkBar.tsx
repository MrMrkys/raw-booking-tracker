'use client'
import { useEffect, useState } from 'react'

/**
 * Bulk actions on the Bookings list. Row checkboxes belong to the form by id (form="bulk"), so the table stays a table.
 * The bar appears once something is ticked and says how many; Escape clears the selection.
 */
export function BulkBar({ action, people, ret }: { action: (fd: FormData) => void | Promise<void>; people: { id: string; name: string }[]; ret: string }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[form="bulk"][name="booking"]')]
    const count = () => setN(boxes().filter((b) => b.checked).length)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && boxes().some((b) => b.checked)) { boxes().forEach((b) => { b.checked = false }); count() } }
    document.addEventListener('change', count)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('change', count); document.removeEventListener('keydown', onKey) }
  }, [])
  const all = (on: boolean) => { document.querySelectorAll<HTMLInputElement>('input[form="bulk"][name="booking"]').forEach((b) => { b.checked = on }); setN(on ? document.querySelectorAll('input[form="bulk"][name="booking"]').length : 0) }
  return (
    <form id="bulk" action={action} hidden={n === 0} aria-label="Bulk actions"
      className="sticky top-2 z-30 card raised card-strong flex flex-wrap items-center gap-2 px-3 py-2 mb-3">
      <input type="hidden" name="ret" value={ret} />
      <strong className="text-sm tabular-nums">{n} selected</strong>
      <button type="button" className="btn !min-h-9" onClick={() => all(true)}>Select all on this page</button>
      <button type="button" className="btn !min-h-9" onClick={() => all(false)}>Clear</button>
      <span className="text-sm text-muted ml-auto">Move to</span>
      <select name="field" aria-label="Which owner" className="input !w-auto !min-h-9" defaultValue="sales_agent_id">
        <option value="sales_agent_id">Sales agent</option><option value="ops_owner_id">Ops owner</option>
      </select>
      <select name="to" aria-label="Person" required className="input !w-auto !min-h-9" defaultValue="">
        <option value="" disabled>Choose a person</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className="btn btn-primary !min-h-9">Reassign</button>
    </form>
  )
}
