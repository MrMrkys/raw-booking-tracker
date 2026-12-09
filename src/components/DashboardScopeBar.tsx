import Link from 'next/link'
import { Check, ChevronDown, Compass } from 'lucide-react'
import { DESTINATIONS, destinationName, type DestinationId } from '@/lib/destination'
import type { Scope } from '@/lib/dashboard'

/** Says which destination the tiles follow, lets you change it, and switches between that destination and all of them. */
export function DashboardScopeBar({ dest, scope, hrefs, back }: { dest: DestinationId; scope: Scope; hrefs: { one: string; all: string }; back: string }) {
  const all = scope === 'all'
  return (
    <div className="glass relative z-20 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[var(--radius-pill)] max-sm:rounded-[var(--radius-xl)] px-4 py-2">
      <Compass size={18} aria-hidden className="shrink-0 text-accent" />
      <p className="text-sm">
        {all && <span className="font-semibold">All destinations · </span>}
        <span className="text-muted">Working on </span><strong className="font-semibold">{destinationName(dest)}</strong>
      </p>
      <details className="group relative max-sm:static">
        <summary className="seg-item !min-h-11 sm:!min-h-9 !px-3 !gap-2 !text-accent list-none [&::-webkit-details-marker]:hidden">
          Change destination<ChevronDown size={15} aria-hidden className="text-muted transition-transform group-open:rotate-180" />
        </summary>
        <ul className="card raised card-strong absolute left-0 right-0 sm:right-auto sm:w-60 top-full z-30 mt-2 p-1.5 grid" aria-label="Change destination">
          {DESTINATIONS.map((d) => (
            <li key={d.id}>
              <a href={`/destination?to=${d.id}&back=${encodeURIComponent(back)}`} aria-current={d.id === dest ? 'true' : undefined}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-md)] px-3 py-2 row-hover ${d.id === dest ? 'font-semibold text-accent' : ''}`}>
                {d.name}{d.id === dest && <Check size={15} aria-hidden />}
              </a>
            </li>
          ))}
        </ul>
      </details>
      <nav aria-label="Dashboard scope" className="seg max-sm:w-full sm:ml-auto">
        <Link href={hrefs.one} scroll={false} aria-current={all ? undefined : 'page'} className="seg-item min-h-11 max-sm:flex-1 justify-center">This destination</Link>
        <Link href={hrefs.all} scroll={false} aria-current={all ? 'page' : undefined} className="seg-item min-h-11 max-sm:flex-1 justify-center">All destinations</Link>
      </nav>
    </div>
  )
}
