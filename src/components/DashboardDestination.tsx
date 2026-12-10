import { Check, ChevronDown } from 'lucide-react'
import { DESTINATIONS, destinationName, type DestinationId } from '@/lib/destination'
import type { Scope } from '@/lib/dashboard'

/** The dropdown beside the Dashboard title. A destination switches the whole app; All destinations changes this page only.
 *  With `pick`, every choice links there instead and nothing else changes. */
export function DashboardDestination(p: { dest: DestinationId; scope: Scope } & ({ hrefs: { one: string; all: string }; pick?: undefined } | { pick: (id: DestinationId | 'all') => string })) {
  const { dest, scope } = p
  const all = scope === 'all'
  const label = all ? 'All destinations' : destinationName(dest)
  const href = p.pick ?? ((id: DestinationId | 'all') => (id === 'all' ? p.hrefs.all : `/destination?to=${id}&back=${encodeURIComponent(p.hrefs.one)}`))
  const items = [
    { id: 'all', name: 'All destinations', on: all, href: href('all') },
    ...DESTINATIONS.map((d) => ({ id: d.id, name: d.name, on: !all && d.id === dest, href: href(d.id) })),
  ]
  return (
    <details className="group relative max-sm:static">
      <summary className="btn inline-flex items-center gap-2 cursor-pointer max-sm:min-h-11 list-none [&::-webkit-details-marker]:hidden">
        <span className="sr-only">Destination: </span>{label}<ChevronDown size={15} aria-hidden className="text-muted transition-transform group-open:rotate-180" />
      </summary>
      <ul className="card raised card-strong absolute left-0 right-0 sm:right-auto sm:w-60 top-full z-30 mt-2 p-1.5 grid" aria-label="Choose a destination">
        {items.map((d) => (
          <li key={d.id} className={d.id === 'all' ? 'border-b border-line pb-1 mb-1' : ''}>
            <a href={d.href} aria-current={d.on ? 'true' : undefined}
              className={`flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-md)] px-3 py-2 row-hover ${d.on ? 'font-semibold text-accent' : ''}`}>
              {d.name}{d.on && <Check size={15} aria-hidden />}
            </a>
          </li>
        ))}
      </ul>
    </details>
  )
}
