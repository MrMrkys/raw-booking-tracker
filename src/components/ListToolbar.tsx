'use client'
import { Search, SlidersHorizontal } from 'lucide-react'
import Link from 'next/link'
import { useId, useState } from 'react'

/**
 * The same top bar on every list: search, a filter icon that opens the filter panel, and the "new" button.
 * One GET form holds the search and every filter field, so pressing Enter or Apply applies them together.
 */
export function ListToolbar({ title, aside, action, q, searchLabel, placeholder, activeFilters = 0, hidden = {}, newButton, children }: {
  title: string; aside?: React.ReactNode; action: string; q?: string; searchLabel: string; placeholder: string; activeFilters?: number
  hidden?: Record<string, string | undefined>; newButton?: React.ReactNode; children?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <form method="get" action={action} role="search" aria-label={searchLabel}>
      {Object.entries(hidden).map(([k, v]) => v ? <input key={k} type="hidden" name={k} value={v} /> : null)}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="flex min-w-[15rem] max-w-2xl grow basis-96 items-center gap-2">
          <div className="relative grow">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input name="q" type="search" defaultValue={q} placeholder={placeholder} aria-label={searchLabel} className="input !min-h-10 !pl-9" />
          </div>
          {children && (
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} aria-label={activeFilters ? `Filters, ${activeFilters} active` : 'Filters'} title="Filters"
              className={`btn !min-h-10 !px-3 relative shrink-0 ${open || activeFilters ? '!border-[var(--accent)]' : ''}`}>
              <SlidersHorizontal size={18} aria-hidden />
              {activeFilters > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-[var(--accent)] px-1 text-xs font-semibold text-[var(--accent-ink)]">{activeFilters}</span>}
            </button>
          )}
          {newButton}
        </div>
        {aside && <div className="ml-auto text-muted">{aside}</div>}
      </div>
      {children && <div id={id} hidden={!open} className="card card-strong mt-3 p-3">{children}</div>}
    </form>
  )
}

export function FilterGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-6 items-end">{children}</div>
}

export function FilterSelect({ name, label, value, options, blank = 'Any' }: { name: string; label: string; value?: string; options: readonly (readonly [string, string])[]; blank?: string | null }) {
  const id = `f-${name}`
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={value ?? ''} className="input">
        {blank !== null && <option value="">{blank}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )
}

export function NewButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="btn btn-primary !min-h-10 shrink-0" aria-label={label} title={label}>
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      <span className="hidden sm:inline">{label}</span>
    </Link>
  )
}
