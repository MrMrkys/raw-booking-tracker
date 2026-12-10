'use client'
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { Globe, LocateFixed, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { RegionCount } from '@/lib/client-map'
import type { DestinationId } from '@/lib/destination'
import { plural } from '@/lib/format'
import countriesJson from '@/lib/world-countries.json'
import landJson from '@/lib/world-land.json'
import { CONTINENTS, CONTINENT_OF, continentColour, COUNTRIES_OF, destinationColour, FOCUS, FOCUS_LABEL_AT, LABEL_AT, POINTS, SHORT, type Continent, type View } from '@/lib/world-map'

// Natural Earth 1:50m land (public domain), simplified. See docs/superpowers/specs/2026-12-10-dashboard-globe-design.md.
const LAND = landJson as unknown as GeoPermissibleObjects
// The countries we operate in.
const COUNTRIES = countriesJson as unknown as Record<string, GeoPermissibleObjects>
const IDS = Object.keys(COUNTRIES_OF) as DestinationId[]
const GRID = geoGraticule10()
const W = 640, H = 440, R = 205, K_MAX = 14
/** Below this zoom the European pins would overlap, so they share one. */
const SPLIT = 2.4
const HOME: View = { lon: 134, lat: -5, k: 1 } // faces Australia, tilted north so Japan and NZ show too
const EUROPE_VIEW: View = { lon: 3, lat: 47.5, k: SPLIT } // the least zoom that shows its pins apart; everything else fits whole at 1
const VIEW_OF: Record<Continent, View> = { oceania: { lon: 145, lat: -28, k: 1 }, asia: { lon: 137, lat: 8, k: 1 }, europe: EUROPE_VIEW }
const inEurope = (id: DestinationId) => CONTINENT_OF[id] === 'europe'
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const LABEL_H = 24
/** The label's box, measured from its dot: it starts at `off` and grows away from the dot. shortcut: width estimated per character, not measured. */
const label = (name: string, n: number, [ox, oy]: [number, number]) => {
  const w = `${name} ${n}`.length * 7.6 + 18
  return { w, bx: ox < 0 ? ox - w : ox > 0 ? ox : -w / 2, by: oy - LABEL_H / 2 }
}
/** Where to turn for a destination: a European one up close, any other with its whole side of the globe. */
const viewFor = (id: DestinationId): View => inEurope(id) ? { lon: POINTS[id][0], lat: POINTS[id][1], k: EUROPE_VIEW.k } : VIEW_OF[CONTINENT_OF[id]]

export default function GlobeView({ counts, focus, target, onPick }: { counts: RegionCount[]; /** the one destination to frame and colour; null shows them all */ focus: DestinationId | null; target: DestinationId | null; onPick: (id: DestinationId) => void }) {
  const home = focus ? FOCUS[focus] : HOME
  const [view, setView] = useState<View>(() => (focus ? home : target ? { ...viewFor(target), k: 1 } : HOME))
  const now = useRef(view), raf = useRef(0)
  const drag = useRef<{ x: number; y: number; from: View; moved: boolean; last: { t: number; view: View; vLon: number; vLat: number } | null } | null>(null)
  const show = (v: View) => { now.current = v; setView(v) }
  const stop = () => cancelAnimationFrame(raf.current)
  const fly = (to: View) => {
    stop()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return show(to)
    const from = now.current, path = geoInterpolate([from.lon, from.lat], [to.lon, to.lat]), start = performance.now()
    const step = (t: number) => {
      const p = clamp((t - start) / 700, 0, 1), e = 1 - (1 - p) ** 4, [lon, lat] = path(e)
      show({ lon, lat, k: from.k + (to.k - from.k) * e })
      if (p < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }
  const spin = (dLon: number, dLat: number) => { stop(); const v = now.current; show({ ...v, lon: v.lon + dLon, lat: clamp(v.lat + dLat, -80, 80) }) }
  const zoom = (by: number) => fly({ ...now.current, k: clamp(now.current.k * by, 1, K_MAX) })
  useEffect(() => stop, [])

  const pick = (id: DestinationId) => { if (!focus) fly(viewFor(id)); onPick(id) }

  const down = (e: PointerEvent<SVGSVGElement>) => { stop(); if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, from: now.current, moved: false, last: null } }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 5) return // still a click: capturing now would take it away from the pin
      d.moved = true
      d.from = now.current
      stop()
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    const deg = (180 / Math.PI / (R * d.from.k)) * (W / e.currentTarget.getBoundingClientRect().width)
    const view = { k: d.from.k, lon: d.from.lon - dx * deg, lat: clamp(d.from.lat + dy * deg, -80, 80) }, t = performance.now(), was = d.last
    const dt = was ? Math.max(1, t - was.t) : 1
    d.last = { t, view, vLon: was ? (view.lon - was.view.lon) / dt : 0, vLat: was ? (view.lat - was.view.lat) / dt : 0 }
    show(view)
  }
  // Let go while moving and the globe glides to a stop.
  const up = () => {
    const last = drag.current?.last
    drag.current = null
    if (!last || performance.now() - last.t > 60 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let { vLon, vLat } = last, t0 = performance.now()
    const glide = (t: number) => {
      const dt = clamp(t - t0, 0, 50), v = now.current, slow = Math.exp(-dt / 350)
      t0 = t
      show({ ...v, lon: v.lon + vLon * dt, lat: clamp(v.lat + vLat * dt, -80, 80) })
      vLon *= slow
      vLat *= slow
      if (Math.hypot(vLon, vLat) > 0.004) raf.current = requestAnimationFrame(glide)
    }
    raf.current = requestAnimationFrame(glide)
  }

  const projection = geoOrthographic().translate([W / 2, H / 2]).scale(R * view.k).rotate([-view.lon, -view.lat]).clipAngle(90)
  const path = geoPath(projection)
  const sphere = path({ type: 'Sphere' }) ?? undefined
  const homeName = focus ? counts.find((c) => c.id === focus)!.name : 'Australia'
  const merged = !focus && view.k < SPLIT
  const europe = counts.filter((c) => inEurope(c.id))
  const sum = (key: 'clients' | 'bookings') => europe.reduce((n, c) => n + c[key], 0)
  const pins = [
    ...counts.filter((c) => (focus ? c.id === focus : !merged || !inEurope(c.id))).map((c) => ({ key: c.id as string, at: POINTS[c.id], off: (focus && FOCUS_LABEL_AT[c.id]) || LABEL_AT[c.id], short: SHORT[c.id], colour: destinationColour(c.id), clients: c.clients,
      label: `${c.name}: ${plural(c.clients, 'client')} on ${plural(c.bookings, 'booking')}. Show the list`, act: () => pick(c.id) })),
    ...(merged ? [{ key: 'europe', at: [EUROPE_VIEW.lon, EUROPE_VIEW.lat] as [number, number], off: [-30, 0] as [number, number], short: 'Europe', colour: continentColour('europe'), clients: sum('clients'),
      label: `Europe: ${plural(sum('clients'), 'client')} on ${plural(sum('bookings'), 'booking')}. Zoom in to ${europe.map((c) => SHORT[c.id]).join(', ')}`, act: () => fly(EUROPE_VIEW) }] : []),
  ].flatMap((p) => {
    const xy = projection(p.at)
    const seen = xy && geoDistance(p.at, [view.lon, view.lat]) < Math.PI / 2 - 0.08 && xy[0] > 0 && xy[0] < W && xy[1] > 0 && xy[1] < H
    return seen ? [{ ...p, x: xy[0], y: xy[1], ...label(p.short, p.clients, p.off) }] : []
  })

  // A selection from the table turns the globe too; the globe's own pins already did.
  const last = useRef(target)
  useEffect(() => {
    if (!target || last.current === target) return
    last.current = target
    if (!focus) fly(viewFor(target))
  }, [target]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto cursor-grab active:cursor-grabbing select-none [&:focus:not(:focus-visible)]:outline-none rounded-[var(--radius-lg)]" style={{ touchAction: 'pan-y' }}
        role="group" tabIndex={0} aria-label="Globe of our clients. Use the arrow keys to spin it, plus and minus to zoom."
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return
          const s = 12 / view.k
          const act = { ArrowLeft: () => spin(-s, 0), ArrowRight: () => spin(s, 0), ArrowUp: () => spin(0, s), ArrowDown: () => spin(0, -s), '+': () => zoom(1.5), '=': () => zoom(1.5), '-': () => zoom(1 / 1.5) }[e.key]
          if (act) { e.preventDefault(); act() }
        }}>
        <defs>
          <radialGradient id="globe-sea" cx="38%" cy="32%" r="75%"><stop offset="0%" style={{ stopColor: 'var(--globe-sea)' }} /><stop offset="100%" style={{ stopColor: 'var(--globe-sea-deep)' }} /></radialGradient>
          <radialGradient id="globe-shade" cx="40%" cy="35%" r="68%"><stop offset="60%" style={{ stopColor: 'var(--globe-shade)', stopOpacity: 0 }} /><stop offset="100%" style={{ stopColor: 'var(--globe-shade)' }} /></radialGradient>
          <radialGradient id="globe-glow"><stop offset="92%" style={{ stopColor: 'var(--globe-glow)' }} /><stop offset="100%" style={{ stopColor: 'var(--globe-glow)', stopOpacity: 0 }} /></radialGradient>
        </defs>
        <circle cx={W / 2} cy={H / 2} r={R * view.k * 1.06} fill="url(#globe-glow)" />
        <path d={sphere} fill="url(#globe-sea)" />
        <path d={path(GRID) ?? undefined} style={{ fill: 'none', stroke: 'var(--globe-line)', strokeWidth: 0.5, opacity: 0.45 }} />
        <path d={path(LAND) ?? undefined} style={{ fill: 'var(--globe-land)', stroke: 'var(--globe-line)', strokeWidth: 0.5 }} />
        {(focus ? [focus] : IDS).flatMap((id) => COUNTRIES_OF[id].map((c) => <path key={id + c} d={path(COUNTRIES[c]) ?? undefined} style={{ fill: destinationColour(id), stroke: 'var(--globe-land)', strokeWidth: 0.6 }} />))}
        <path d={sphere} fill="url(#globe-shade)" />
        {pins.map((p) => (
          <g key={p.key} role="button" tabIndex={0} aria-label={p.label} transform={`translate(${p.x} ${p.y})`} className="group cursor-pointer" style={{ outline: 'none' }}
            onClick={p.act} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.act() } }}>
            <title>{p.label}</title>
            <g className="max-sm:scale-[1.9]">{/* the drawing shrinks on a phone; the labels must not */}
              <line x2={clamp(0, p.bx, p.bx + p.w)} y2={p.by + LABEL_H / 2} style={{ stroke: 'var(--ink)', strokeWidth: 1.2 }} />
              <circle r={12} fill="transparent" />
              <circle r={4} style={{ fill: 'var(--surface)', stroke: 'var(--ink)', strokeWidth: 1.5 }} />
              <rect x={p.bx - 4} y={p.by - 4} width={p.w + 8} height={LABEL_H + 8} rx={16} className="opacity-0 group-focus-visible:opacity-100" style={{ fill: 'none', stroke: 'var(--focus)', strokeWidth: 2.5 }} />
              <rect x={p.bx} y={p.by} width={p.w} height={LABEL_H} rx={12} className="group-hover:[stroke-width:3]" style={{ fill: 'var(--surface)', stroke: p.colour, strokeWidth: 1.8 }} />
              <text x={p.bx + p.w / 2} y={p.by + LABEL_H / 2} dy="0.35em" textAnchor="middle" fontSize={13} fontWeight={500} style={{ fill: 'var(--ink)' }}>{p.short} <tspan fontWeight={700}>{p.clients}</tspan></text>
            </g>
          </g>
        ))}
      </svg>
      {!focus && <div className="mt-2 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Turn the globe to">
        {CONTINENTS.map((c) => (
          <button key={c.id} type="button" onClick={() => fly(VIEW_OF[c.id])} className="btn !px-3 text-sm max-sm:min-h-11">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: continentColour(c.id) }} />{c.name}
            <span className="tabular-nums text-muted">{counts.filter((x) => CONTINENT_OF[x.id] === c.id).reduce((n, x) => n + x.clients, 0)}</span>
          </button>
        ))}
      </div>}
      <div className="absolute top-2 right-2 grid gap-1 max-sm:static max-sm:mt-2 max-sm:flex max-sm:justify-center">
        <button type="button" onClick={() => zoom(1.5)} disabled={view.k >= K_MAX} aria-label="Zoom in" title="Zoom in" className="btn !p-0 size-11 sm:!min-h-9 sm:size-9 grid place-items-center"><Plus size={16} aria-hidden /></button>
        <button type="button" onClick={() => zoom(1 / 1.5)} disabled={view.k <= 1} aria-label="Zoom out" title="Zoom out" className="btn !p-0 size-11 sm:!min-h-9 sm:size-9 grid place-items-center"><Minus size={16} aria-hidden /></button>
        <button type="button" onClick={() => fly(home)} aria-label={`Back to ${homeName}`} title={`Back to ${homeName}`} className="btn !p-0 size-11 sm:!min-h-9 sm:size-9 grid place-items-center">{focus ? <LocateFixed size={16} aria-hidden /> : <Globe size={16} aria-hidden />}</button>
      </div>
    </div>
  )
}
