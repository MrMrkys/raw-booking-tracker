'use client'
import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

/**
 * A pop-up window for editing. Pages render it when the address holds an edit/new/add parameter; closing
 * (the X, Escape, a click outside, or Cancel) goes to `closeHref`, which drops that parameter.
 */
export function Modal({ title, closeHref, children }: { title: string; closeHref: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const router = useRouter()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => { if (d?.open) d.close() }
  }, [])
  const close = () => router.replace(closeHref, { scroll: false })
  return (
    <dialog ref={ref} aria-label={title} className="modal"
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => { if (e.target === ref.current) close() }}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="font-semibold">{title}</h2>
        <button type="button" onClick={close} aria-label="Close" className="icon-btn"><X size={18} aria-hidden /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}
