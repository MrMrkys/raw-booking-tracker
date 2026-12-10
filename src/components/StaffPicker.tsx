'use client'
import { UserPlus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { usePopover } from '@/lib/use-popover'

/** `job` is set for the people already on this booking (Sales, Ops); they are listed first. */
export type TeamMember = { id: string; name: string; job?: string }

/** End of the note form: who needs to act, by when, and the save button that says how many tasks it will create. */
export function StaffPicker({ people, destination }: { people: TeamMember[]; destination: string }) {
  const { open, setOpen, root, trigger } = usePopover()
  const panel = useRef<HTMLDivElement>(null)
  const due = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [q, setQ] = useState('')
  useEffect(() => { if (open) panel.current?.scrollIntoView({ block: 'nearest' }); else setQ('') }, [open])

  const toggle = (id: string) => setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id])
  const found = people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()))
  const groups: [string, TeamMember[]][] = [['On this booking', found.filter((p) => p.job)], [`${destination} team`, found.filter((p) => !p.job)]]

  return (
    <>
      {people.length > 0 && (
        <div role="group" aria-label="Who needs to act" className="md:col-start-2 grid gap-3">
          {/* On phones the open list needs room below it, or a short page cannot scroll its Done button clear of the bottom bar. */}
          <div ref={root} className={`relative flex flex-wrap items-center gap-2 ${open ? 'max-md:mb-96' : ''}`}>
            <button ref={trigger} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" className="btn"><UserPlus size={16} aria-hidden />Assign people</button>
            {!picked.length && <span className="text-sm text-muted">Optional. Gives them a task.</span>}
            {people.filter((p) => picked.includes(p.id)).map((p) => (
              <span key={p.id} className="chip chip-accent !py-0 !pr-0.5 !pl-3 !text-sm">
                <input type="hidden" name="tag" value={p.id} />{p.name}
                <button type="button" onClick={() => { toggle(p.id); trigger.current?.focus() }} aria-label={`Remove ${p.name}`} className="grid place-items-center size-11 md:size-8 rounded-full cursor-pointer hover:bg-[var(--hover)]"><X size={15} aria-hidden /></button>
              </span>
            ))}
            {/* Hangs off a button that never moves, so ticking someone does not shift the list. */}
            {open && (
              <div ref={panel} role="dialog" aria-label="Assign people" className="card raised absolute z-30 left-0 top-12 scroll-mb-4 max-md:scroll-mb-24 w-full md:w-88 overflow-hidden bg-[var(--surface)]">
                <div className="p-2.5 border-b border-line">
                  {/* form="" keeps it out of the note form: searching is not an unsaved change, and Enter does not save the note. */}
                  <input type="search" form="" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && found.length === 1) { toggle(found[0].id); setQ('') } }}
                    aria-label="Search names" placeholder="Search names" autoComplete="off" className="input" />
                </div>
                <div className="max-h-[min(17rem,42vh)] overflow-y-auto overscroll-contain px-1.5 pb-1.5">
                  {groups.map(([title, members]) => members.length > 0 && (
                    <div key={title} role="group" aria-label={title}>
                      <p className="px-2.5 pt-2.5 pb-1 text-xs text-muted">{title}</p>
                      {members.map((p) => (
                        <label key={p.id} className="flex items-center gap-2.5 min-h-11 md:min-h-10 px-2.5 rounded-lg cursor-pointer hover:bg-[var(--hover)]">
                          <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} />{p.name}
                          {p.job && <span className="ml-auto text-xs text-muted">{p.job}</span>}
                        </label>
                      ))}
                    </div>
                  ))}
                  {!found.length && <p className="p-2.5 text-sm text-muted">No one by that name on this team.</p>}
                </div>
                <div className="flex items-center justify-between border-t border-line py-2 pl-4 pr-2.5">
                  <span role="status" className="text-sm">{picked.length ? `${picked.length} chosen` : 'No one chosen'}</span>
                  <button type="button" className="btn" onClick={() => { setOpen(false); (due.current ?? trigger.current)?.focus() }}>Done</button>
                </div>
              </div>
            )}
          </div>
          {picked.length > 0 && (
            <div>
              <label className="label" htmlFor="tag-due">Due date (required)</label>
              <input ref={due} id="tag-due" name="due_date" type="date" required aria-describedby="tag-help" className="input !w-48" />
              <p id="tag-help" className="mt-1.5 text-xs text-muted">Each person gets a task in {destination}.</p>
            </div>
          )}
        </div>
      )}
      <button className="btn btn-primary md:col-start-2 justify-self-start">Add note{picked.length > 0 && ` and ${picked.length} ${picked.length === 1 ? 'task' : 'tasks'}`}</button>
    </>
  )
}
