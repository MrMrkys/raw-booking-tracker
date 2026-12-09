import { MapPinned, Search } from 'lucide-react'
import Link from 'next/link'
import { clientsOf, mapBookings, missingEndCount, regionCounts, tripDay, type MapView } from '@/lib/client-map'
import { dashHref, type Scope } from '@/lib/dashboard'
import { DESTINATIONS, destinationName, type DestinationId } from '@/lib/destination'
import { fmtDate, leadName } from '@/lib/format'
import type { Booking } from '@/lib/types'
import { EUROPE_PATH, EUROPE_VIEWBOX, REGION_POINTS, WORLD_PATH, WORLD_VIEWBOX } from '@/lib/world-map'

const SHORT: Record<DestinationId, string> = { camino: 'Camino', uk: 'UK', au: 'Australia', nz: 'NZ', alps: 'ALPS', it: 'Italy', jp: 'Japan' }
const VIEWS: { id: MapView; label: string }[] = [{ id: 'won', label: 'All WON' }, { id: 'onroute', label: 'On route today' }]
const [, , WORLD_W, WORLD_H] = WORLD_VIEWBOX.split(' ').map(Number)
const [, , EU_W, EU_H] = EUROPE_VIEWBOX.split(' ').map(Number)
// Europe inset sits in the empty South Pacific, bottom left, at 1 world unit per inset unit.
const INSET = { x: 4, y: 130, w: 150, h: 150 }
const R_MIN = 9, R_MAX = 20
// Hover/focus labels are drawn after every circle so none is covered; each link is a named peer (static classes so Tailwind sees them).
const PEER: Record<DestinationId, [string, string]> = {
  camino: ['peer/camino', 'peer-hover/camino:opacity-100 peer-focus-visible/camino:opacity-100'],
  uk: ['peer/uk', 'peer-hover/uk:opacity-100 peer-focus-visible/uk:opacity-100'],
  au: ['peer/au', 'peer-hover/au:opacity-100 peer-focus-visible/au:opacity-100'],
  nz: ['peer/nz', 'peer-hover/nz:opacity-100 peer-focus-visible/nz:opacity-100'],
  alps: ['peer/alps', 'peer-hover/alps:opacity-100 peer-focus-visible/alps:opacity-100'],
  it: ['peer/it', 'peer-hover/it:opacity-100 peer-focus-visible/it:opacity-100'],
  jp: ['peer/jp', 'peer-hover/jp:opacity-100 peer-focus-visible/jp:opacity-100'],
}
const TIP_FONT = 9, TIP_CHAR = 5, TIP_H = 28 // shortcut: width estimated per character, not measured
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const summary = (name: string, clients: number, bookings: number) => `${name}: ${plural(clients, 'client')} on ${plural(bookings, 'booking')}`

export function ClientMap({ bookings, routes, today, view, region, range, q, scope, canFixEndDates }: {
  bookings: Booking[]; routes: { id: string; name: string }[]; today: string; view: MapView; region: DestinationId | null; range?: string; q?: string; scope: Scope; canFixEndDates: boolean
}) {
  const find = q?.trim() ?? ''
  const href = (v: MapView, r: DestinationId | null, keepFind = true) =>
    dashHref({ range, map: v !== 'won' ? v : undefined, region: r ?? undefined, q: find && keepFind ? find : undefined, scope })
  const pick = (id: DestinationId) => href(view, region === id ? null : id)
  const routeName = new Map(routes.map((r) => [r.id, r.name]))
  // A search narrows the whole map, so the circles show where the matching clients are.
  const needle = find.toLowerCase()
  const rows = mapBookings(bookings, view, today).filter((b) => !needle || [leadName(b), routeName.get(b.route_id), b.vt_ref, b.trip_code].some((t) => t?.toLowerCase().includes(needle)))
  const counts = regionCounts(rows)
  const total = { clients: counts.reduce((n, c) => n + c.clients, 0), bookings: counts.reduce((n, c) => n + c.bookings, 0) }
  const peak = Math.max(1, ...counts.map((c) => c.clients))
  // Area tracks the count; the floor keeps the number inside readable.
  const circles = counts.filter((c) => c.clients > 0).map((c) => {
    const p = REGION_POINTS[c.id], r = Math.max(R_MIN, R_MAX * Math.sqrt(c.clients / peak))
    const x = p.inset ? INSET.x + (p.x * INSET.w) / EU_W : Math.min(WORLD_W - r - 2, p.x)
    const y = p.inset ? INSET.y + (p.y * INSET.h) / EU_H : p.y
    // Label box: two lines, kept inside the frame the circle is in; above the circle unless that leaves the frame.
    const f = p.inset ? INSET : { x: 0, y: 0, w: WORLD_W, h: WORLD_H }
    const line2 = `${plural(c.clients, 'client')} on ${plural(c.bookings, 'booking')}`
    const w = Math.max(c.name.length, line2.length) * TIP_CHAR + 10
    const tx = Math.max(f.x + 2, Math.min(f.x + f.w - 2 - w, x - w / 2))
    const above = y - r - 6 - TIP_H
    const ty = above >= f.y + 2 ? above : Math.min(y + r + 6, f.y + f.h - 2 - TIP_H)
    return { ...c, x, y, r, below: c.id === 'it', tip: { x: tx, y: ty, w, line2 } }
  })
  const missing = missingEndCount(bookings, today)
  const note = missing === 1 ? '1 WON trip has started but has no usable end date. The map may be missing it.' : `${missing} WON trips have started but have no usable end date. The map may be missing them.`
  const name = region ? destinationName(region) : 'All destinations'
  const sel = region ? rows.filter((b) => b.destination === region) : find ? rows : []
  const perRoute = [...sel.reduce((m, b) => m.set(b.route_id, (m.get(b.route_id) ?? 0) + clientsOf(b)), new Map<string, number>())].sort((a, z) => z[1] - a[1])
  const selCount = region ? counts.find((c) => c.id === region) : total

  return (
    <section aria-labelledby="map" className="tile min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="map" className="tile-title !text-base">
          <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] bg-accent-soft text-accent"><MapPinned size={17} aria-hidden /></span>
          Where our clients are <span className="text-xs font-normal text-muted">All destinations</span>
        </h2>
        <div className="flex gap-1" role="group" aria-label="Map view">
          {VIEWS.map((v) => <Link key={v.id} href={href(v.id, region)} scroll={false} aria-current={view === v.id ? 'true' : undefined} className={`chip ${view === v.id ? 'chip-accent' : ''}`}>{v.label}</Link>)}
        </div>
      </div>

      {/* Look-up: one compact row instead of a list of every destination. Works without script (a GET form). */}
      <form action="/dashboard" role="search" aria-label="Find clients on the map" className="mt-3 flex flex-wrap items-center gap-2">
        {range && <input type="hidden" name="range" value={range} />}
        {view !== 'won' && <input type="hidden" name="map" value={view} />}
        {scope === 'all' && <input type="hidden" name="scope" value="all" />}
        <label className="relative grow basis-56">
          <span className="sr-only">Client, route or VT reference</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" name="q" defaultValue={find} placeholder="Find a client, route or VT ref" className="input !pl-9" />
        </label>
        <label className="grow basis-44 sm:grow-0">
          <span className="sr-only">Destination</span>
          <select name="region" defaultValue={region ?? ''} className="input">
            <option value="">All destinations ({total.clients})</option>
            {DESTINATIONS.map((d) => <option key={d.id} value={d.id}>{d.name} ({counts.find((c) => c.id === d.id)?.clients ?? 0})</option>)}
          </select>
        </label>
        <button className="btn">Show</button>
      </form>

      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] items-start">
        <div>
          <svg viewBox={WORLD_VIEWBOX} className="w-full h-auto" role="group" aria-label={`Map: ${plural(total.clients, 'client')} on ${plural(total.bookings, 'booking')} across all destinations`}>
            <path d={WORLD_PATH} style={{ fill: 'var(--line-strong)' }} aria-hidden />
            <svg x={INSET.x} y={INSET.y} width={INSET.w} height={INSET.h} viewBox={EUROPE_VIEWBOX} aria-hidden>
              <rect width={EU_W} height={EU_H} rx={6} style={{ fill: 'var(--surface)' }} />
              <path d={EUROPE_PATH} style={{ fill: 'var(--line-strong)' }} />
            </svg>
            <rect x={INSET.x} y={INSET.y} width={INSET.w} height={INSET.h} rx={6} style={{ fill: 'none', stroke: 'var(--line-input)' }} aria-hidden />
            <text x={INSET.x + INSET.w - 6} y={INSET.y + 12} textAnchor="end" fontSize={10} style={{ fill: 'var(--muted)' }} aria-hidden>Europe</text>
            {circles.map((c) => {
              const on = c.id === region, label = summary(c.name, c.clients, c.bookings)
              // Inline outline: none, because the global :focus-visible outline is unlayered and beats Tailwind's outline-none; the dashed ring shows focus.
              return (
                <Link key={c.id} href={pick(c.id)} scroll={false} aria-label={label} aria-current={on ? 'true' : undefined} className={`group ${PEER[c.id][0]}`} style={{ outline: 'none' }}>
                  <title>{label}</title>
                  <circle cx={c.x} cy={c.y} r={c.r + 5} className="opacity-0 group-focus-visible:opacity-100" style={{ fill: 'none', stroke: 'var(--focus)', strokeWidth: 2, strokeDasharray: '3 2' }} />
                  <circle cx={c.x} cy={c.y} r={c.r} style={{ fill: 'var(--accent)', opacity: on ? 1 : 0.78, stroke: on ? 'var(--ink)' : 'none', strokeWidth: 2.5 }} />
                  <text x={c.x} y={c.y} dy="0.35em" textAnchor="middle" fontSize={c.clients >= 100 ? 9 : 11} fontWeight={700} style={{ fill: 'var(--accent-ink)' }}>{c.clients}</text>
                  <text x={c.x} y={c.below ? c.y + c.r + 11 : c.y - c.r - 4} textAnchor="middle" fontSize={11} fontWeight={on ? 700 : 500} style={{ fill: 'var(--ink)' }}>{SHORT[c.id]}</text>
                </Link>
              )
            })}
            {circles.map((c) => (
              <g key={c.id} aria-hidden className={`pointer-events-none opacity-0 ${PEER[c.id][1]}`}>
                <rect x={c.tip.x} y={c.tip.y} width={c.tip.w} height={TIP_H} rx={4} style={{ fill: 'var(--surface)', stroke: 'var(--line-strong)' }} />
                <text x={c.tip.x + 5} y={c.tip.y + 11} fontSize={TIP_FONT} fontWeight={700} style={{ fill: 'var(--ink)' }}>{c.name}</text>
                <text x={c.tip.x + 5} y={c.tip.y + 22} fontSize={TIP_FONT} style={{ fill: 'var(--ink)' }}>{c.tip.line2}</text>
              </g>
            ))}
          </svg>
        </div>

        <table className="w-full text-sm max-lg:hidden">
          <caption className="sr-only">Clients and bookings per region</caption>
          <thead><tr><th className="th !px-2">Region</th><th className="th !px-2 text-right">Clients</th><th className="th !px-2 text-right">Bookings</th></tr></thead>
          <tbody>
            {counts.map((c) => {
              const on = c.id === region
              return (
                <tr key={c.id} aria-current={on ? 'true' : undefined} className={on ? 'bg-accent-soft font-semibold' : 'row-hover'}>
                  <td className="td !px-2 !py-1.5"><Link href={pick(c.id)} scroll={false} className={`underline-offset-2 hover:underline ${on ? 'text-accent' : ''}`}>{c.name}</Link></td>
                  <td className={`td !px-2 !py-1.5 text-right tabular-nums ${c.clients ? '' : 'text-muted'}`}>{c.clients}</td>
                  <td className={`td !px-2 !py-1.5 text-right tabular-nums ${c.bookings ? '' : 'text-muted'}`}>{c.bookings}</td>
                </tr>
              )
            })}
            <tr className="font-semibold"><td className="td !px-2 !py-1.5 !border-b-0">Total</td><td className="td !px-2 !py-1.5 !border-b-0 text-right tabular-nums">{total.clients}</td><td className="td !px-2 !py-1.5 !border-b-0 text-right tabular-nums">{total.bookings}</td></tr>
          </tbody>
        </table>
      </div>

      {missing > 0 && <p className="mt-2 text-xs text-warn">{canFixEndDates ? <Link href="/admin/insightly?view=end-dates" className="underline">{note}</Link> : note}</p>}

      {(region || find) && selCount && (
        <div className="mt-4 border-t border-line pt-3" role="region" aria-label={find ? 'Search results' : `${name} clients`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="font-semibold">{find && <>Matching “{find}” in </>}{name} · {plural(selCount.clients, 'client')} on {plural(selCount.bookings, 'booking')}</h3>
            <Link href={href(view, null, false)} scroll={false} className="text-sm underline text-accent">Clear</Link>
          </div>
          {perRoute.length > 0 && <p className="mt-1 text-sm text-muted">{perRoute.map(([id, n]) => `${routeName.get(id) ?? 'Unknown route'} ${n}`).join(' · ')}</p>}
          {sel.length ? (
            <div className="mt-2 max-h-96 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface"><tr><th className="th !px-2">Lead client</th>{!region && <th className="th !px-2">Destination</th>}<th className="th !px-2">Route</th><th className="th !px-2">Start – End</th><th className="th !px-2 text-right">Clients</th>{view === 'onroute' && <th className="th !px-2">Day</th>}</tr></thead>
                <tbody>
                  {sel.map((b) => {
                    const d = view === 'onroute' ? tripDay(b, today) : null
                    return (
                      <tr key={b.id} className="row-hover">
                        <td className="td !px-2"><Link href={`/bookings/${b.id}`} className="font-medium hover:underline">{leadName(b)}</Link></td>
                        {!region && <td className="td !px-2 whitespace-nowrap">{SHORT[b.destination as DestinationId]}</td>}
                        <td className="td !px-2">{routeName.get(b.route_id) ?? ''}</td>
                        <td className="td !px-2 whitespace-nowrap tabular-nums">{fmtDate(b.trip_start_date)}{b.trip_end_date ? ` – ${fmtDate(b.trip_end_date)}` : ''}</td>
                        <td className="td !px-2 text-right tabular-nums">{clientsOf(b)}</td>
                        {view === 'onroute' && <td className="td !px-2 whitespace-nowrap">{d ? `Day ${d.day} of ${d.of}` : ''}</td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-2 text-sm text-muted">{find ? `No clients match “${find}”${region ? ` in ${name}` : ''}.` : `No clients in ${name} for this view.`}</p>}
        </div>
      )}
    </section>
  )
}
