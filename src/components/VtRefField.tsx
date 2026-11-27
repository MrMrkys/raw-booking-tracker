'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { STATUS_LABEL } from '@/lib/domain'

type Hit = { id: string; vt_ref: string; destination: string; trip_start_date: string; status: string; lead: string }
const NAMES: Record<string, string> = { camino: 'Camino Route', uk: 'United Kingdom', au: 'Australia', nz: 'New Zealand', alps: 'ALPS' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmt = (d: string) => { const [y, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]} ${y}` }

/** Free-typed VT reference that checks the database as you type, so a wrong reference is caught before saving. */
export function VtRefField({ defaultValue = '', name = 'vt_ref', required = true }: { defaultValue?: string; name?: string; required?: boolean }) {
  const id = useId()
  const [value, setValue] = useState(defaultValue)
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const typed = value.trim()

  useEffect(() => {
    if (typed.length < 2) { setHits(null); return }
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/booking-lookup?q=${encodeURIComponent(typed)}`, { signal: ctl.signal })
        setHits(r.ok ? ((await r.json()).results as Hit[]) : null)
      } catch {}
    }, 200)
    return () => { clearTimeout(t); ctl.abort() }
  }, [typed])

  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [])

  const exact = hits?.find((h) => h.vt_ref?.toLowerCase() === typed.toLowerCase())
  const showList = open && hits && hits.length > 0 && !exact

  return (
    <div ref={box} className="relative">
      <input id={id} name={name} value={value} autoComplete="off" required={required} maxLength={40} aria-describedby={`${id}-s`} aria-expanded={!!showList} aria-controls={`${id}-l`}
        onChange={(e) => { setValue(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }} className="input font-mono" />
      {showList && (
        <ul id={`${id}-l`} className="card card-strong raised absolute z-20 mt-1 w-full max-h-64 overflow-auto p-1">
          {hits!.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => { setValue(h.vt_ref); setOpen(false) }} className="w-full text-left px-3 py-2 rounded-md hover:bg-[var(--hover)] cursor-pointer">
                <span className="font-mono text-sm">{h.vt_ref}</span>
                <span className="block text-xs text-muted">{h.lead || 'No traveller'} · starts {fmt(h.trip_start_date)} · {NAMES[h.destination] ?? h.destination}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p id={`${id}-s`} role="status" aria-live="polite" className="mt-1.5 text-xs min-h-5">
        {typed.length < 2 ? <span className="text-muted">Type the VT reference. Matching bookings appear as you type.</span>
          : hits === null ? <span className="text-muted">Checking…</span>
          : exact ? <span className="chip chip-ok !whitespace-normal">Found: {exact.lead || 'No traveller'} · starts {fmt(exact.trip_start_date)} · {NAMES[exact.destination] ?? exact.destination}{exact.status !== 'won' && ` · ${STATUS_LABEL[exact.status as keyof typeof STATUS_LABEL] ?? exact.status}`}</span>
          : hits.length ? <span className="text-muted">No exact match yet. Pick a suggestion or keep typing.</span>
          : <span className="chip chip-warn !whitespace-normal">No booking has this VT reference. Check it before saving.</span>}
      </p>
    </div>
  )
}
