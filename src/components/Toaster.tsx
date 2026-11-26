'use client'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'

type Toast = { id: number; kind: 'saved' | 'error'; msg: string }
const SAVED_MS = 5000

/**
 * Turns the `saved` / `error` message that a save redirects with into a small pop-up, then removes it from the address
 * so a refresh or Back does not show it again. Saved messages fade after a few seconds (and wait while you hover or
 * focus them). Errors stay until dismissed, because the person has to read them and act. While an edit pop-up is open,
 * its own error line shows the message instead.
 */
export function Toaster() {
  const sp = useSearchParams()
  const path = usePathname()
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const handled = useRef('')

  useEffect(() => {
    const saved = sp.get('saved'), error = sp.get('error')
    if (!saved && !error) { handled.current = ''; return }
    const key = `${saved}|${error}`
    if (handled.current === key) return // the effect can run twice for one address
    handled.current = key
    const inModal = !!document.querySelector('dialog.modal')
    const next: Toast[] = []
    if (saved) next.push({ id: ++seq.current, kind: 'saved', msg: saved })
    if (error && !inModal) next.push({ id: ++seq.current, kind: 'error', msg: error })
    const u = new URL(window.location.href)
    u.searchParams.delete('saved')
    if (!inModal) u.searchParams.delete('error')
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
    if (next.length) setToasts((t) => [...t, ...next])
  }, [sp, path])

  const drop = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  if (!toasts.length) return null
  return (
    <div className="toaster" aria-live="polite">
      {toasts.map((t) => <ToastItem key={t.id} toast={t} onClose={drop} />)}
    </div>
  )
}

function ToastItem({ toast, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (toast.kind !== 'saved' || paused) return
    const h = setTimeout(() => onClose(toast.id), SAVED_MS)
    return () => clearTimeout(h)
  }, [toast, paused, onClose])
  const ok = toast.kind === 'saved'
  return (
    <div role={ok ? 'status' : 'alert'} className={`toast ${ok ? 'toast-ok' : 'toast-bad'}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      {ok ? <CircleCheck size={18} aria-hidden className="shrink-0" /> : <CircleAlert size={18} aria-hidden className="shrink-0" />}
      <span className="toast-msg">{toast.msg}</span>
      <button type="button" onClick={() => onClose(toast.id)} aria-label="Dismiss" className="toast-x"><X size={16} aria-hidden /></button>
    </div>
  )
}
