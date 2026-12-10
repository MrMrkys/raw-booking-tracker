'use client'
import { X } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'

const MODAL_PARAMS = ['edit', 'new', 'add', 'rename', 'editline', 'booking', 'delete', 'saved', 'error', 'msg']

/** The page the pop-up was opened from: the current address without the pop-up parameters, so filters, view, search and month stay. */
function backUrl(fallback: string) {
  try {
    const u = new URL(window.location.href)
    for (const k of MODAL_PARAMS) u.searchParams.delete(k)
    return u.pathname + (u.search || '')
  } catch { return fallback }
}

/**
 * A pop-up window for editing. Pages render it when the address holds an edit/new/add parameter. Closing (X, Escape,
 * a click outside, or Cancel) returns to the same page without that parameter. onClose replaces that for a pop-up opened in the browser.
 */
export function Modal({ title, closeHref, onClose, children }: { title: string; closeHref: string; onClose?: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const router = useRouter()
  const error = useSearchParams().get('error')
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) {
      d.showModal()
      d.querySelector<HTMLElement>('.modal-body input:not([type=hidden]), .modal-body select, .modal-body textarea')?.focus()
    }
    return () => { if (d?.open) d.close() }
  }, [])
  const close = () => {
    if (!onClose) return router.replace(backUrl(closeHref), { scroll: false })
    ref.current?.close() // gives focus back to whatever opened it
    onClose()
  }
  return (
    <dialog ref={ref} aria-label={title} className="modal"
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => { if (e.target === ref.current) close() }}>
      <header className="modal-head">
        <h2>{title}</h2>
        <button type="button" onClick={close} aria-label="Close" className="modal-x"><X size={18} aria-hidden /></button>
      </header>
      <div className="modal-body" onClick={(e) => { if ((e.target as HTMLElement).closest('[data-modal-cancel]')) close() }}>{error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm mb-4 !whitespace-normal">{error}</p>}{children}</div>
    </dialog>
  )
}

/** The Cancel button inside a pop-up form. */
export function ModalCancel() {
  return <button type="button" data-modal-cancel className="btn">Cancel</button>
}
