'use client'
import { useEffect } from 'react'

/**
 * One way of saving a small inline edit: a field marked `data-autosave-field` saves as soon as you commit it, meaning you
 * choose an option, tick a box, or leave a text field after changing it. The field may belong to a form elsewhere on the
 * page (the `form` attribute). Forms that hold such fields carry `data-autosave`, so PendingForms leaves them alone.
 * Long forms with a Save bar (Booking details) are different on purpose: one save for many related fields.
 */
export function Autosave() {
  useEffect(() => {
    const recent = new WeakSet<HTMLFormElement>()
    const onChange = (e: Event) => {
      const el = e.target as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) | null
      if (!el?.matches?.('[data-autosave-field]')) return
      const form = el.form
      // A half-filled required field is not saved; a second change inside a moment (Enter after leaving) is one save.
      if (!form || !form.checkValidity() || recent.has(form)) return
      recent.add(form)
      setTimeout(() => recent.delete(form), 800)
      form.requestSubmit()
    }
    document.addEventListener('change', onChange)
    return () => document.removeEventListener('change', onChange)
  }, [])
  return null
}
