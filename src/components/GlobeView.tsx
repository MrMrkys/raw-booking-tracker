'use client'
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { Globe, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { RegionCount } from '@/lib/client-map'
import type { DestinationId } from '@/lib/destination'
import { plural } from '@/lib/format'
import landJson from '@/lib/world-land.json'
import { destinationColour, POINTS, SHORT } from '@/lib/world-map'

type View = { lon: number; lat: number; k: number }
// Natural Earth 1:50m land (public domain), simplified. See docs/superpowers/specs/2026-12-10-dashboard-globe-design.md.
const LAND = landJson as unknown as GeoPermissibleObjects
const GRID = geoGraticule10()
const W = 640, H = 440, R = 205, K_MAX = 6
const EUROPE: DestinationId[] = ['camino', 'uk', 'alps', 'it']
/** Below this zoom the European pins would overlap, so they share one. */
const SPLIT = 2.4
const WORLD: View = { lon: 70, lat: 10, k: 1 } // Europe, Japan and Australia all in sight
const EUROPE_VIEW: View = { lon: 3, lat: 47.5, k: 3.4 }
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const facing = (id: DestinationId, k: number): View => ({ lon: POINTS[id][0], lat: clamp(POINTS[id][1], -60, 60), k })

export default function GlobeView({ counts, target, onPick }: { counts: RegionCount[]; target: DestinationId | null; onPick: (id: DestinationId) => void }) {
  const [view, setView] = useState<View>(() => (target ? facing(target, 1) : WORLD))
  const now = useRef(view), raf = useRef(0)
  const drag = useRef<{ x: number; y: number; from: View; moved: boolean } | null>(null)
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

  const pick = (id: DestinationId) => { fly(facing(id, EUROPE.includes(id) ? EUROPE_VIEW.k : Math.max(now.current.k, 1.4))); onPick(id) }

  const down = (e: PointerEvent<SVGSVGElement>) => { if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, from: now.current, moved: false } }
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
    show({ k: d.from.k, lon: d.from.lon - dx * deg, lat: clamp(d.from.lat + dy * deg, -80, 80) })
  }
  const up = () => { drag.current = null }

  const projection = geoOrthographic().translate([W / 2, H / 2]).scale(R * view.k).rotate([-view.lon, -view.lat]).clipAngle(90)
  const path = geoPath(projection)
  const peak = Math.max(1, ...counts.map((c) => c.clients))
  const merged = view.k < SPLIT
  const europe = counts.filter((c) => EUROPE.includes(c.id))
  const sum = (key: 'clients' | 'bookings') => europe.reduce((n, c) => n + c[key], 0)
  const pins = [
    ...counts.filter((c) => !merged || !EUROPE.includes(c.id)).map((c) => ({ key: c.id as string, at: POINTS[c.id], short: SHORT[c.id], colour: destinationColour(c.id), clients: c.clients,
      label: `${c.name}: ${plural(c.clients, 'client')} on ${plural(c.bookings, 'booking')}. Show the list`, act: () => pick(c.id) })),
    ...(merged ? [{ key: 'europe', at: [EUROPE_VIEW.lon, EUROPE_VIEW.lat] as [number, number], short: 'Europe', colour: 'var(--accent)', clients: sum('clients'),
      label: `Europe: ${plural(sum('clients'), 'client')} on ${plural(sum('bookings'), 'booking')}. Zoom in to ${europe.map((c) => SHORT[c.id]).join(', ')}`, act: () => fly(EUROPE_VIEW) }] : []),
  ].flatMap((p) => {
    const xy = projection(p.at)
    const seen = xy && geoDistance(p.at, [view.lon, view.lat]) < Math.PI / 2 - 0.08 && xy[0] > 0 && xy[0] < W && xy[1] > 0 && xy[1] < H
    return seen ? [{ ...p, x: xy[0], y: xy[1], r: clamp(19 * Math.sqrt(p.clients / peak), 11, 22) }] : []
  })

  // A selection from the table turns the globe too; the globe's own pins already did.
  const last = useRef(target)
  useEffect(() => {
    if (!target || last.current === target) return
    last.current = target
    fly(facing(target, EUROPE.includes(target) ? EUROPE_VIEW.k : 1.4))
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
        <path d={path({ type: 'Sphere' }) ?? undefined} style={{ fill: 'var(--globe-sea)', stroke: 'var(--line-strong)' }} />
        <path d={path(GRID) ?? undefined} style={{ fill: 'none', stroke: 'var(--globe-grid)', strokeWidth: 0.6 }} />
        <path d={path(LAND) ?? undefined} style={{ fill: 'var(--globe-land)' }} />
        {pins.map((p) => (
          <g key={p.key} role="button" tabIndex={0} aria-label={p.label} transform={`translate(${p.x} ${p.y})`} className="group cursor-pointer" style={{ outline: 'none' }}
            onClick={p.act} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.act() } }}>
            <title>{p.label}</title>
            <g className="max-sm:scale-[1.9]">{/* the drawing shrinks on a phone; the pins must not */}
            <circle r={18} fill="transparent" />
            <circle r={p.r + 5} className="opacity-0 group-focus-visible:opacity-100" style={{ fill: 'none', stroke: 'var(--focus)', strokeWidth: 2.5 }} />
            <circle r={p.r} style={{ fill: p.colour, stroke: 'var(--surface)', strokeWidth: 2 }} />
            <text dy="0.35em" textAnchor="middle" fontSize={p.clients >= 100 ? 11 : 12} fontWeight={700} style={{ fill: 'var(--d-ink)' }}>{p.clients}</text>
            <text y={p.key === 'it' ? p.r + 15 : -p.r - 6} textAnchor="middle" fontSize={13} fontWeight={600} className="group-hover:underline" style={{ fill: 'var(--ink)', stroke: 'var(--surface)', strokeWidth: 3, paintOrder: 'stroke' }}>{p.short}</text>
            </g>
          </g>
        ))}
      </svg>
      <div className="absolute bottom-2 right-2 grid gap-1">
        <button type="button" onClick={() => zoom(1.5)} disabled={view.k >= K_MAX} aria-label="Zoom in" title="Zoom in" className="btn !p-0 size-11 sm:!min-h-9 sm:size-9 grid place-items-center"><Plus size={16} aria-hidden /></button>
        <button type="button" onClick={() => zoom(1 / 1.5)} disabled={view.k <= 1} aria-label="Zoom out" title="Zoom out" className="btn !p-0 size-11 sm:!min-h-9 sm:size-9 grid place-items-center"><Minus size={16} aria-hidden /></button>
        <button type="button" onClick={() => fly(WORLD)} aria-label="Show the whole world" title="Show the whole world" className="btn !p-0 size-11 sm:!min-h-9 sm:size-9 grid place-items-center"><Globe size={16} aria-hidden /></button>
      </div>
    </div>
  )
}
