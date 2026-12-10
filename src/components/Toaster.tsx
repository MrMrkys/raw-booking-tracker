'use client'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { undoReassign } from '@/app/(app)/admin/reassign/actions'
import { putBack, undoList } from '@/app/(app)/cs/actions'

type Toast = { id: number; kind: 'saved' | 'error'; msg: string; undo?: { token: string; ret: string } }
const SAVED_MS = 5000
const UNDO_MS = 15000 // a toast with an Undo button stays longer, so there is time to decide

/**
 * Turns the `saved` / `error` message that a save redirects with into a small pop-up, then removes it from the address
 * so a refresh or Back does not show it again. Saved messages fade after a few seconds (and wait while you hover or
 * focus them). A bulk move comes with an undo token and its toast gets an Undo button. Errors stay until dismissed, because the person has to read them and act. While an edit pop-up is open,
 * its own error line shows the message instead.
 */
export function Toaster() {
  const sp = useSearchParams()
  const path = usePathname()
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const handled = useRef('')

  useEffect(() => {
    const saved = sp.get('saved'), error = sp.get('error'), undo = sp.get('undo')
    if (!saved && !error) { handled.current = ''; return }
    const key = `${saved}|${error}|${undo}`
    if (handled.current === key) return // the effect can run twice for one address
    handled.current = key
    const inModal = !!document.querySelector('dialog.modal')
    const next: Toast[] = []
    const u = new URL(window.location.href)
    u.searchParams.delete('saved')
    u.searchParams.delete('undo')
    if (!inModal) u.searchParams.delete('error')
    if (saved) next.push({ id: ++seq.current, kind: 'saved', msg: saved, undo: undo ? { token: undo, ret: u.pathname + u.search } : undefined })
    if (error && !inModal) next.push({ id: ++seq.current, kind: 'error', msg: error })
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
    const h = setTimeout(() => onClose(toast.id), toast.undo ? UNDO_MS : SAVED_MS)
    return () => clearTimeout(h)
  }, [toast, paused, onClose])
  const ok = toast.kind === 'saved'
  return (
    <div role={ok ? 'status' : 'alert'} className={`toast ${ok ? 'toast-ok' : 'toast-bad'}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      {ok ? <CircleCheck size={18} aria-hidden className="shrink-0" /> : <CircleAlert size={18} aria-hidden className="shrink-0" />}
      <span className="toast-msg">{toast.msg}</span>
      {toast.undo && (
        toast.undo.token.startsWith('cs:') ? (
          <form action={putBack} className="shrink-0">
            <input type="hidden" name="id" value={toast.undo.token.slice(3)} />
            <button className="btn !min-h-8 !px-3 text-sm">Undo</button>
          </form>
        ) : toast.undo.token.startsWith('list:') ? (
          <form action={undoList} className="shrink-0">
            <input type="hidden" name="token" value={toast.undo.token} />
            <button className="btn !min-h-8 !px-3 text-sm">Undo</button>
          </form>
        ) : (
          <form action={undoReassign} className="shrink-0">
            <input type="hidden" name="token" value={toast.undo.token} /><input type="hidden" name="ret" value={toast.undo.ret} />
            <button className="btn !min-h-8 !px-3 text-sm">Undo</button>
          </form>
        )
      )}
      <button type="button" onClick={() => onClose(toast.id)} aria-label="Dismiss" className="toast-x"><X size={16} aria-hidden /></button>
    </div>
  )
}
