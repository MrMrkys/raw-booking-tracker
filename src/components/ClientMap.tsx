import { MapPinned, Search } from 'lucide-react'
import Link from 'next/link'
import { ClientTable } from './ClientTable'
import { MapExplorer } from './MapExplorer'
import { mapBookings, missingEndCount, regionCounts, toClientRow, type MapView } from '@/lib/client-map'
import { dashHref, type Scope } from '@/lib/dashboard'
import { destinationName, type DestinationId } from '@/lib/destination'
import { leadName, plural } from '@/lib/format'
import type { Booking } from '@/lib/types'

const VIEWS: { id: MapView; label: string }[] = [{ id: 'won', label: 'All Clients' }, { id: 'onroute', label: 'On route this month' }]

export function ClientMap({ bookings, routes, today, view, range, q, scope, focus, canFixEndDates }: {
  bookings: Booking[]; routes: { id: string; name: string }[]; today: string; view: MapView; range?: string; q?: string; scope: Scope; focus: DestinationId | null; canFixEndDates: boolean
}) {
  const find = q?.trim() ?? ''
  const href = (v: MapView, keepFind = true) => dashHref({ view: 'map', range, map: v !== 'won' ? v : undefined, q: find && keepFind ? find : undefined, scope })
  const routeName = new Map(routes.map((r) => [r.id, r.name]))
  // A search narrows the whole map, so the pins show where the matching clients are.
  const needle = find.toLowerCase()
  const found = mapBookings(bookings, view, today).filter((b) => !needle || [leadName(b), routeName.get(b.route_id), b.vt_ref, b.trip_code].some((t) => t?.toLowerCase().includes(needle)))
  const counts = regionCounts(found)
  // Only what the lists show goes to the browser: a booking also holds dietary and medical notes.
  const rows = found.map((b) => toClientRow(b, routeName.get(b.route_id) ?? ''))
  const clients = counts.reduce((n, c) => n + c.clients, 0)
  const missing = view === 'won' ? missingEndCount(bookings, today) : 0
  const note = missing === 1 ? '1 WON trip has started but has no usable end date. The map may be missing it.' : `${missing} WON trips have started but have no usable end date. The map may be missing them.`

  return (
    <section aria-labelledby="map" className="tile min-w-0 lg:col-span-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="map" className="tile-title !text-base">
            <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] bg-accent-soft text-accent"><MapPinned size={17} aria-hidden /></span>
            Where our clients are
          </h2>
          <p className="mt-1 text-xs text-muted">{view === 'won' ? 'WON trips not yet finished' : 'WON trips starting this month'}. {focus ? `The map shows ${destinationName(focus)}; the table lists every destination.` : 'Every destination.'} Drag to spin; select a label to see its clients.</p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Map view">
          {VIEWS.map((v) => <Link key={v.id} href={href(v.id)} scroll={false} aria-current={view === v.id ? 'true' : undefined} className={`chip max-sm:min-h-11 ${view === v.id ? 'chip-accent' : ''}`}>{v.label}</Link>)}
        </div>
      </div>

      <form action="/dashboard" role="search" aria-label="Find clients on the map" className="mt-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="view" value="map" />
        {range && <input type="hidden" name="range" value={range} />}
        {view !== 'won' && <input type="hidden" name="map" value={view} />}
        {scope === 'all' && <input type="hidden" name="scope" value="all" />}
        <label className="relative grow basis-56">
          <span className="sr-only">Client, route or VT reference</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" name="q" defaultValue={find} placeholder="Find a client, route or VT ref" className="input !pl-9" />
        </label>
        <button className="btn">Find</button>
      </form>

      <MapExplorer counts={counts} rows={rows} focus={focus} />

      {missing > 0 && <p className="mt-2 text-xs text-warn">{canFixEndDates ? <Link href="/admin/insightly?view=end-dates" className="underline">{note}</Link> : note}</p>}

      {find && (
        <div className="mt-4 border-t border-line pt-3" role="region" aria-label="Search results">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="font-semibold">Matching “{find}” · {plural(clients, 'client')} on {plural(rows.length, 'booking')}</h3>
            <Link href={href(view, false)} scroll={false} className="text-sm underline text-accent">Clear</Link>
          </div>
          {rows.length ? <div className="mt-2 max-h-96 overflow-y-auto"><ClientTable rows={rows} showDestination /></div> : <p className="mt-2 text-sm text-muted">No clients match “{find}”.</p>}
        </div>
      )}
    </section>
  )
}
