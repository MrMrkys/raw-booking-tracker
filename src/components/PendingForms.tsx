'use client'
import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/**
 * Saving feedback for every plain server-action form: the button that was pressed shows it is working,
 * and a second press is ignored until the page moves on (or 8 seconds pass, in case nothing navigates).
 * ActionForm handles its own forms, so they are skipped here.
 */
export function PendingForms() {
  const path = usePathname()
  const query = useSearchParams().toString()

  useEffect(() => {
    const clear = () => document.querySelectorAll('[data-pending-submit]').forEach((n) => {
      n.removeAttribute('data-pending-submit'); n.removeAttribute('aria-busy')
    })
    clear()
    const timers: number[] = []
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement
      if (!(form instanceof HTMLFormElement) || form.closest('[data-action-form],[data-autosave]') || form.getAttribute('method')?.toLowerCase() === 'get') return
      if (form.hasAttribute('data-pending-submit')) { e.preventDefault(); e.stopImmediatePropagation(); return }
      const btn = e.submitter as HTMLElement | null
      for (const n of [form, btn]) if (n) { n.setAttribute('data-pending-submit', ''); n.setAttribute('aria-busy', 'true') }
      timers.push(window.setTimeout(clear, 8000))
    }
    window.addEventListener('submit', onSubmit, true)
    return () => { window.removeEventListener('submit', onSubmit, true); timers.forEach(clearTimeout) }
  }, [path, query])

  return null
}
