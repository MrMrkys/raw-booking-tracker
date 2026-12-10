'use client'
import { useSearchParams } from 'next/navigation'
import type { MouseEvent, ReactNode } from 'react'
import { parseDashView, type DashView } from '@/lib/dashboard'

type View = { key: DashView; label: string; n: number; sub: string; icon: ReactNode; warn?: boolean; destination: ReactNode; panel: ReactNode }

/** The dashboard's numbers are its buttons: choosing one shows that view below. The view is in the address, so Back works. */
export function DashboardViews({ title, aside, views }: { title: ReactNode; aside: ReactNode; views: View[] }) {
  const params = useSearchParams()
  const key = parseDashView(Object.fromEntries(params))
  const active = views.find((v) => v.key === key) ?? views[0]
  const href = (k: DashView) => {
    const q = new URLSearchParams(params.toString())
    q.set('view', k)
    q.delete('region') // an open client list closes with the map
    return `/dashboard?${q}`
  }
  // Every view is already here, so the address changes without asking the server again. New-tab clicks stay normal links.
  const pick = (e: MouseEvent, k: DashView) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (k !== active.key) window.history.pushState(null, '', href(k))
  }
  return (
    <div className="grid gap-[var(--gap-bento)]">
      <header className="relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2">{title}{active.destination}{aside}</header>
      <nav aria-label="Dashboard views" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2 sm:gap-[var(--gap-bento)]">
        {views.map((v) => (
          <a key={v.key} href={href(v.key)} onClick={(e) => pick(e, v.key)} aria-current={v.key === active.key ? 'page' : undefined}
            className="tile dash-card max-sm:!px-3 max-sm:!py-2.5 max-sm:last:col-span-2 grid content-start gap-1">
            <span className="flex items-center gap-2 text-sm">{v.icon}{v.label}</span>
            <span className={`text-2xl sm:text-3xl font-bold tabular-nums leading-none ${v.warn ? 'text-warn' : ''}`}>{v.n.toLocaleString('en-AU')}</span>
            <span className="text-xs text-muted max-sm:hidden">{v.sub}</span>
          </a>
        ))}
      </nav>
      <div className="bento items-start">{active.panel}</div>
    </div>
  )
}
