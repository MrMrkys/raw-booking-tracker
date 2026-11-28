'use client'

/** A button that opens another tab of the booking page (the tabs are client state, so a link would not switch them). */
export function TabJump({ tab, children, className = 'btn !min-h-9' }: { tab: string; children: React.ReactNode; className?: string }) {
  const go = () => {
    const t = document.querySelector<HTMLElement>(`[role=tab][data-tab="${tab}"]`)
    t?.click()
    t?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    t?.focus()
  }
  return <button type="button" onClick={go} className={className}>{children}</button>
}

/** A checklist row that saves as soon as the status changes, or when you leave the note after changing it. */
export function ChecklistRow({ action, label, status, note, options, disabled, saved, due }: {
  action: (fd: FormData) => void | Promise<void>
  label: string
  status: string
  note: string
  options: [string, string][]
  disabled: boolean
  /** When this row was last saved, already formatted with its time zone. */
  saved?: { text: string; title: string }
  /** Open and past its lead time: "urgent" when the trip starts within 14 days. */
  due?: 'due' | 'urgent'
}) {
  const submit = (el: HTMLElement) => el.closest('form')?.requestSubmit()
  return (
    <form action={action} data-autosave className="grid md:grid-cols-[170px_minmax(220px,260px)_1fr] gap-2 items-center">
      <span className="font-medium">{label}{due && <span className={`chip ml-2 align-middle ${due === 'urgent' ? 'chip-warn' : 'text-ink !border-line-input'}`}>Due</span>}{saved && <span role="status" className="block text-xs font-normal text-muted" title={saved.title}>Saved {saved.text}</span>}</span>
      <select name="status" defaultValue={status} aria-label={`${label} status`} className="input" disabled={disabled} onChange={(e) => submit(e.currentTarget)}>
        {options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input name="note" defaultValue={note} aria-label={`${label} note`} placeholder="Note" className="input" disabled={disabled}
        onBlur={(e) => { if (e.currentTarget.value !== note) submit(e.currentTarget) }} />
      <button className="sr-only">Save {label}</button>
    </form>
  )
}

/** A submit button that asks first, for steps that cannot be taken back (such as removing a traveller). */
export function ConfirmButton({ formAction, confirm, className, children }: { formAction: (fd: FormData) => void | Promise<void>; confirm: string; className?: string; children: React.ReactNode }) {
  return <button formAction={formAction} formNoValidate className={className} onClick={(e) => { if (!window.confirm(confirm)) e.preventDefault() }}>{children}</button>
}
