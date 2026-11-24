'use client'
import { Compass, Globe2, Mountain, Sprout, Trees } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

const REGIONS = [
  { id: 'camino', name: 'Camino Route', blurb: 'Francés, Portugués, Norte, Primitivo, Le Puy and more', icon: Compass, href: '/bookings/new/camino' },
  { id: 'uk', name: 'United Kingdom', blurb: 'Walking trips across the UK', icon: Trees },
  { id: 'au', name: 'Australia', blurb: 'Walking trips in Australia', icon: Globe2 },
  { id: 'nz', name: 'New Zealand', blurb: 'Walking trips in New Zealand', icon: Sprout },
  { id: 'alps', name: 'ALPS', blurb: 'Walking trips in the Alps', icon: Mountain },
] as const

export function RegionCards() {
  const [note, setNote] = useState('')
  return (
    <div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {REGIONS.map((r) => {
          const Icon = r.icon
          const body = (
            <>
              <span className="flex items-center justify-between">
                <Icon size={22} aria-hidden className={'href' in r ? 'text-accent' : 'text-muted'} />
                {!('href' in r) && <span className="chip">Coming soon</span>}
              </span>
              <span className="mt-4 block text-base font-semibold">{r.name}</span>
              <span className="mt-1 block text-sm text-muted">{r.blurb}</span>
            </>
          )
          const cls = 'card card-strong block w-full text-left p-5 min-h-36 transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:raised cursor-pointer'
          return (
            <li key={r.id}>
              {'href' in r
                ? <Link href={r.href} className={cls}>{body}</Link>
                : <button type="button" className={`${cls} opacity-80`} onClick={() => setNote(`${r.name} bookings are coming soon. For now, use Camino Route.`)}>{body}</button>}
            </li>
          )
        })}
      </ul>
      <p role="status" aria-live="polite" className={note ? 'chip chip-warn mt-4 !rounded-md !px-3 !py-2 !text-sm' : 'sr-only'}>{note}</p>
    </div>
  )
}
