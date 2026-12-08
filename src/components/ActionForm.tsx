'use client'
import { useEffect, useRef, useState, useTransition } from 'react'

/** What a form action returns when it does not succeed. On success the action redirects instead. */
export type FormResult = { error: string; field?: string; tab?: string } | void

/**
 * A form that keeps what was typed when the save fails. The server action returns an error (and the field it is about)
 * instead of reloading the page, so nothing is lost: the message shows at the top of the form, the tab holding the field
 * opens and the field gets focus. It also warns before leaving the page with unsaved changes, and blocks a second submit.
 * `precheck` runs in the browser first, for rules that can be checked without the server (such as the date rules).
 * `guard` runs before that and can ask the person something (a dialog); it returns the form data to send, or null to stop.
 * Fields elsewhere on the page can belong to the form with the `form` attribute (the form's `id`); they count too.
 * With `bar`, a save bar appears at the bottom of the screen while there are unsaved changes (Save and Discard).
 */
export function ActionForm({ id, action, precheck, guard, bar, className, children }: {
  id?: string
  action: (fd: FormData) => Promise<FormResult>
  precheck?: (fd: FormData) => FormResult
  guard?: (fd: FormData) => Promise<FormData | null>
  bar?: boolean
  className?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [dirty, setDirty] = useState(false)
  const dirtyRef = useRef(false)
  const mark = (v: boolean) => { dirtyRef.current = v; setDirty(v) }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirtyRef.current) e.preventDefault() }
    // Listen on the whole page, so fields joined with the form attribute (outside the <form>) count as changes too.
    const edit = (e: Event) => { const f = (e.target as HTMLInputElement | null)?.form; if (f && f === ref.current) mark(true) }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('input', edit)
    document.addEventListener('change', edit)
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('input', edit); document.removeEventListener('change', edit) }
  }, [])

  const show = (r: { error: string; field?: string; tab?: string }) => {
    setError(r.error)
    const form = ref.current
    if (!form) return
    const named = r.field ? form.elements.namedItem(r.field) : null
    const el = named instanceof HTMLElement ? named : named instanceof RadioNodeList ? (named[0] as HTMLElement | undefined) ?? null : null
    const panel = el?.closest<HTMLElement>('[data-panel]')?.dataset.panel ?? r.tab
    if (panel) document.querySelector<HTMLElement>(`[role=tab][data-tab="${panel}"]`)?.click()
    el?.closest('details')?.setAttribute('open', '')
    setTimeout(() => {
      if (el) { el.focus(); el.setAttribute('aria-invalid', 'true') }
      else document.getElementById(`${id ?? 'form'}-error`)?.scrollIntoView({ block: 'center' })
    }, 0)
  }

  const submit = async (form: HTMLFormElement) => {
    if (pending) return
    let fd: FormData | null = new FormData(form)
    if (guard) fd = await guard(fd)
    if (!fd) return
    const early = precheck?.(fd)
    if (early) return show(early)
    setError(null)
    for (const n of Array.from(form.elements)) n.removeAttribute('aria-invalid')
    const wasDirty = dirtyRef.current
    dirtyRef.current = false // the page is about to move on; do not warn about leaving
    const data = fd
    start(async () => {
      const r = await action(data)
      if (r) { dirtyRef.current = wasDirty; show(r) }
      else setDirty(false)
    })
  }

  const discard = () => {
    ref.current?.reset()
    setError(null)
    mark(false)
  }

  return (
    <form ref={ref} id={id} data-action-form onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget) }} className={className} aria-busy={pending} data-pending={pending || undefined}>
      {error && !bar && <p role="alert" id={`${id ?? 'form'}-error`} className="sticky top-2 z-30 shadow-sm chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal mb-4 block">{/[.!?]$/.test(error) ? error : error + '.'} Nothing you typed has been lost.</p>}
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      {bar && (dirty || pending || error) && (
        <div role="region" aria-label="Unsaved changes" className="save-bar glass raised">
          {error
            ? <p role="alert" id={`${id ?? 'form'}-error`} className="basis-full text-sm font-medium text-bad">{/[.!?]$/.test(error) ? error : error + '.'} Nothing you typed has been lost.</p>
            : null}
          <span className="text-sm font-medium">{pending ? 'Saving…' : 'You have unsaved changes'}</span>
          <span className="flex gap-2 ml-auto">
            <button type="button" onClick={discard} disabled={pending} className="btn">Discard</button>
            <button className="btn btn-primary" disabled={pending}>Save changes</button>
          </span>
        </div>
      )}
    </form>
  )
}
