'use client'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { ClientTable } from './ClientTable'
import { Modal } from './Modal'
import type { ClientRow, RegionCount } from '@/lib/client-map'
import type { DestinationId } from '@/lib/destination'
import { plural } from '@/lib/format'
import { destinationColour } from '@/lib/world-map'

// Browser only: the outline loads separately, and its coordinates can differ in the last digit between server and browser.
const GlobeView = dynamic(() => import('./GlobeView'), { ssr: false, loading: () => <div className="aspect-[640/490]" /> })

/** The globe, the table of destinations and the pop-up client list. The open destination is kept in the address, so Back returns to it. */
export function MapExplorer({ counts, rows, focus }: { counts: RegionCount[]; rows: ClientRow[]; focus: DestinationId | null }) {
  const params = useSearchParams()
  const open = counts.find((c) => c.id === params.get('region'))
  const [target, setTarget] = useState<DestinationId | null>(open?.id ?? null)
  const href = (id: DestinationId | null) => {
    const q = new URLSearchParams(params.toString())
    if (id) q.set('region', id)
    else q.delete('region')
    return `${window.location.pathname}${q.size ? `?${q}` : ''}`
  }
  // The rows are already here, so the address changes without asking the server again.
  const pick = (id: DestinationId) => { setTarget(id); window.history.pushState(null, '', href(id)) }
  const close = () => window.history.replaceState(null, '', href(null))

  const total = { clients: counts.reduce((n, c) => n + c.clients, 0), bookings: counts.reduce((n, c) => n + c.bookings, 0) }
  const sel = open ? rows.filter((r) => r.destination === open.id) : []
  const perRoute = [...sel.reduce((m, r) => m.set(r.route, (m.get(r.route) ?? 0) + r.clients), new Map<string, number>())].sort((a, z) => z[1] - a[1])

  return (
    <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] items-center">
      {/* The drawing is 640 by 440: capping its width by the window's height keeps the whole globe on screen. */}
      <div className="mx-auto w-full max-w-[calc(clamp(23.5rem,100dvh-27rem,34rem)*640/440)]"><GlobeView counts={counts} focus={focus} target={target} onPick={pick} /></div>
      <table className="w-full text-sm">
        <caption className="sr-only">Clients and bookings per destination</caption>
        <thead><tr><th className="th !px-2">Destination</th><th className="th !px-2 text-right">Clients</th><th className="th !px-2 text-right">Bookings</th></tr></thead>
        <tbody>
          {counts.map((c) => (
            <tr key={c.id} aria-current={c.id === focus || undefined} className={`row-hover ${c.id === focus ? 'bg-accent-soft font-semibold' : ''}`}>
              <td className="td !px-2 !py-0.5"><button type="button" onClick={() => pick(c.id)} aria-haspopup="dialog" className="flex min-h-11 sm:min-h-8 w-full cursor-pointer items-center gap-2 text-left underline-offset-2 hover:underline">
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: !focus || c.id === focus ? destinationColour(c.id) : 'var(--line-strong)' }} />{c.name}
              </button></td>
              <td className={`td !px-2 !py-0.5 align-middle text-right tabular-nums ${c.clients ? '' : 'text-muted'}`}>{c.clients}</td>
              <td className={`td !px-2 !py-0.5 align-middle text-right tabular-nums ${c.bookings ? '' : 'text-muted'}`}>{c.bookings}</td>
            </tr>
          ))}
          <tr className="font-semibold"><td className="td !px-2 !border-b-0">Total</td><td className="td !px-2 !border-b-0 text-right tabular-nums">{total.clients}</td><td className="td !px-2 !border-b-0 text-right tabular-nums">{total.bookings}</td></tr>
        </tbody>
      </table>

      {open && (
        <Modal key={open.id} title={`${open.name} clients`} closeHref="/dashboard" onClose={close}>
          <p className="flex items-center gap-2 font-semibold"><span aria-hidden className="size-3 rounded-full" style={{ background: destinationColour(open.id) }} />{plural(open.clients, 'client')} on {plural(open.bookings, 'booking')}</p>
          {perRoute.length > 0 && <p className="mt-1 mb-3 text-sm text-muted">{perRoute.map(([name, n]) => `${name || 'Unknown route'} ${n}`).join(' · ')}</p>}
          {sel.length ? <ClientTable rows={sel} /> : <p className="mt-2 text-sm text-muted">No clients in {open.name} for this view.</p>}
        </Modal>
      )}
    </div>
  )
}
