'use client'
import { useState } from 'react'

/** Activity's filter buttons: switch on the page (all rows are already loaded), keep ?show= in the address for copied links. */
export function ActivityFilter({ items, counts, initial, children }: { items: readonly (readonly [string, string])[]; counts: Record<string, number>; initial: string; children: React.ReactNode }) {
  const [show, setShow] = useState(initial)
  const pick = (k: string) => {
    setShow(k)
    history.replaceState(history.state, '', k === 'all' ? '/admin/insightly' : `/admin/insightly?show=${k}`)
  }
  const css = items.filter(([k]) => k !== 'all').map(([k]) => `[data-show="${k}"] tr[data-g]:not([data-g~="${k}"]){display:none}`).join('')
    + '[data-show] tr[data-empty]{display:none}[data-none] tr[data-empty]{display:table-row}'
  return (
    <>
      <style>{css}</style>
      <nav aria-label="Show" className="seg glass flex-wrap max-sm:grid max-sm:grid-cols-2">
        {items.map(([k, label]) => (
          <button key={k} type="button" onClick={() => pick(k)} aria-current={show === k ? 'page' : undefined} className="seg-item max-sm:justify-between">
            {label}<span className="seg-count">{counts[k] ?? 0}</span>
          </button>
        ))}
      </nav>
      <div data-show={show} data-none={counts[show] ? undefined : ''}>{children}</div>
    </>
  )
}
