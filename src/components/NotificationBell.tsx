'use client'
import { Bell } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { fmtDate } from '@/lib/format'
import { bellLabels, manilaToday, type TaskStatus } from '@/lib/issues'
import { usePopover } from '@/lib/use-popover'

type Person = { display_name: string } | null
export type BellTask = { id: string; task: string; due_date: string; status: TaskStatus; priority: number; assigned_at: string; booking_id: string | null; giver: Person; doer: Person }
export type BellData = { dest: string | null; name: string; open: BellTask[]; done: BellTask[] }

const ACTIVE = 5 * 60_000
/** When the person last did anything, as IdleGuard records it. */
const lastActive = () => { try { return Number(localStorage.getItem('ra:last')) } catch { return Date.now() } }

/** The bell on every page: my tasks in the chosen destination. On phones it stays at the top right; on desktop it sits above the account button. */
export function NotificationBell() {
  const path = usePathname(), query = useSearchParams().toString()
  const { open, setOpen, root, trigger } = usePopover()
  const [data, setData] = useState<BellData | null>(null)
  const [seen, setSeen] = useState(0)

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/bell', { cache: 'no-store' })
      if (r.ok && !r.redirected) setData(await r.json())
    } catch { /* keep the last list */ }
  }, [])
  // The layout does not re-render on navigation. The query changes after a save too, so a finished task leaves at once.
  useEffect(() => { void load() }, [load, path, query])
  useEffect(() => {
    // Close to the idle limit a request would end the session before IdleGuard warns, so check only while someone is active.
    const check = () => { if (!document.hidden && Date.now() - lastActive() < ACTIVE) void load() }
    const id = setInterval(check, 60_000)
    window.addEventListener('focus', check)
    return () => { clearInterval(id); window.removeEventListener('focus', check) }
  }, [load])

  const toggle = () => {
    if (!open && data?.dest) {
      const key = `bell:${data.dest}`
      try { setSeen(Number(localStorage.getItem(key))); localStorage.setItem(key, String(Date.now())) } catch {}
    }
    setOpen(!open)
  }

  const n = data?.open.length ?? 0
  const today = manilaToday()
  const items = data ? [...data.open, ...data.done] : []
  return (
    <div ref={root} className="fixed z-40 right-[4.25rem] top-3 md:top-auto md:right-4 md:bottom-[4.5rem] md:mb-[env(safe-area-inset-bottom)]">
      {open && (
        <div role="dialog" aria-label="Notifications" className="card raised card-strong fixed inset-x-3 top-16 md:absolute md:inset-x-auto md:top-auto md:right-0 md:bottom-full md:mb-3 md:w-80 max-h-[60vh] overflow-y-auto">
          <p className="p-4 pb-2 font-medium">{data?.dest ? `Your tasks, ${data.name}` : 'Notifications'}</p>
          {data?.dest && items.length > 0 && (
            <ul>
              {items.map((t) => (
                <li key={t.id} className="border-t border-line">
                  {/* A plain link: the booking's tabs ignore a new ?tab= when that booking is already open. */}
                  <a href={t.booking_id ? `/bookings/${t.booking_id}?tab=notes` : '/tasks'} className="block px-4 py-3 hover:bg-[var(--hover)]">
                    <span className="flex flex-wrap gap-1">{bellLabels(t, today, seen).map((l) => <span key={l} className={`chip ${l === 'Overdue' ? 'chip-warn' : l === 'Done' ? 'chip-ok' : ''}`}>{l}</span>)}</span>
                    <span className="block line-clamp-2 break-words">{t.task}</span>
                    <span className="block text-xs text-muted">{t.status === 'done' ? `Finished by ${t.doer?.display_name ?? 'Unknown'}` : `From ${t.giver?.display_name ?? 'Unknown'}, due ${fmtDate(t.due_date)}`}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {data?.dest && !items.length && <p className="px-4 pb-3 text-muted">Nothing waiting for you.</p>}
          {!data && <p className="px-4 pb-3 text-muted">Your tasks have not loaded yet.</p>}
          <div className="border-t border-line p-2">
            {data && !data.dest
              ? <a href={`/destinations?back=${encodeURIComponent(path)}`} className="nav-link">Pick a destination to see your tasks</a>
              : <Link href="/tasks" onClick={() => setOpen(false)} className="nav-link">See all tasks</Link>}
          </div>
        </div>
      )}
      <button ref={trigger} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={n ? `Notifications, ${n} open ${n === 1 ? 'task' : 'tasks'}` : 'Notifications'}
        className="glass raised relative grid place-items-center size-11 rounded-full cursor-pointer text-ink transition-colors hover:border-[var(--ink)]">
        <Bell size={18} aria-hidden />
        {n > 0 && <span aria-hidden className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[var(--accent)] px-1 text-xs font-semibold leading-5 text-[var(--accent-ink)] tabular-nums">{n > 99 ? '99+' : n}</span>}
      </button>
    </div>
  )
}
