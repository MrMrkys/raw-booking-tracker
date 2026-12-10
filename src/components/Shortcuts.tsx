'use client'
import { useEffect, useRef, useState } from 'react'

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/** Keyboard shortcuts: / search this list, N new record, G then D/B/I go to Dashboard/Bookings/Client issues, ? shows this list. */
export function Shortcuts() {
  const [open, setOpen] = useState(false)
  const dlg = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let g = 0
    const go = (href: string) => { const a = document.querySelector<HTMLAnchorElement>(`nav a[href="${href}"]`); a ? a.click() : (location.href = href) }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]:not(#shortcuts)')) return
      const k = e.key.toLowerCase()
      if (Date.now() - g < 1200) {
        g = 0
        const to = { d: '/dashboard', b: '/bookings', i: '/complaints', t: '/tasks' }[k]
        if (to) { e.preventDefault(); go(to) }
        return
      }
      if (k === '/') { const s = document.querySelector<HTMLInputElement>('main input[type="search"]'); if (s) { e.preventDefault(); s.focus(); s.select() } }
      else if (k === 'n') { const a = document.querySelector<HTMLAnchorElement>('main a[data-new]'); if (a) { e.preventDefault(); a.click() } }
      else if (k === 'g') g = Date.now()
      else if (e.key === '?') { e.preventDefault(); setOpen(true) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { const d = dlg.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open])
  const rows: [string, string][] = [['/', 'Search the list on this page'], ['N', 'New booking or new issue'], ['G then D', 'Go to Dashboard'], ['G then B', 'Go to Opportunities'], ['G then I', 'Go to Client issues'], ['G then T', 'Go to Tasks'], ['Esc', 'Close a window or clear ticked bookings'], ['?', 'Show this list']]
  return (
    <dialog id="shortcuts" ref={dlg} className="modal !w-[min(26rem,calc(100%-2rem))]" onClose={() => setOpen(false)} aria-labelledby="sc-t">
      <div className="p-5">
        <h2 id="sc-t" className="text-base font-semibold">Keyboard shortcuts</h2>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {rows.map(([k, v]) => <div key={k} className="contents"><dt><kbd className="chip !text-ink font-mono">{k}</kbd></dt><dd className="text-muted self-center">{v}</dd></div>)}
        </dl>
        <div className="mt-5 flex justify-end"><button type="button" className="btn" onClick={() => setOpen(false)}>Close</button></div>
      </div>
    </dialog>
  )
}
