'use client'
import { useEffect, useRef, useState, useTransition } from 'react'

/** What a form action returns when it does not succeed. On success the action redirects instead. */
export type FormResult = { error: string; field?: string; tab?: string } | void

/**
 * A form that keeps what was typed when the save fails. The server action returns an error (and the field it is about)
 * instead of reloading the page, so nothing is lost: the message shows at the top of the form, the tab holding the field
 * opens and the field gets focus. It also warns before leaving the page with unsaved changes, and blocks a second submit.
 * `precheck` runs in the browser first, for rules that can be checked without the server (such as the date rules).
 */
export function ActionForm({ action, precheck, className, children }: {
  action: (fd: FormData) => Promise<FormResult>
  precheck?: (fd: FormData) => FormResult
  className?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const dirty = useRef(false)

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const show = (r: { error: string; field?: string; tab?: string }) => {
    setError(r.error)
    const form = ref.current
    if (!form) return
    const el = r.field ? form.querySelector<HTMLElement>(`[name="${CSS.escape(r.field)}"]`) : null
    const panel = el?.closest<HTMLElement>('[data-panel]')?.dataset.panel ?? r.tab
    if (panel) document.querySelector<HTMLElement>(`[role=tab][data-tab="${panel}"]`)?.click()
    setTimeout(() => {
      if (el) { el.focus(); el.setAttribute("aria-invalid", "true") }
      else form.querySelector<HTMLElement>('[role=alert]')?.scrollIntoView({ block: 'center' })
    }, 0)
  }

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const fd = new FormData(e.currentTarget)
    const early = precheck?.(fd)
    if (early) return show(early)
    setError(null)
    e.currentTarget.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'))
    const wasDirty = dirty.current
    dirty.current = false // the page is about to move on; do not warn about leaving
    start(async () => {
      const r = await action(fd)
      if (r) { dirty.current = wasDirty; show(r) }
    })
  }

  return (
    <form ref={ref} data-action-form onSubmit={onSubmit} onInput={() => { dirty.current = true }} className={className} aria-busy={pending} data-pending={pending || undefined}>
      {error && <p role="alert" id="form-error" className="sticky top-2 z-30 shadow-sm chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal mb-4 block">{/[.!?]$/.test(error) ? error : error + "."} Nothing you typed has been lost.</p>}
      <fieldset disabled={pending} className="contents">{children}</fieldset>
    </form>
  )
}
