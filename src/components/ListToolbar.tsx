'use client'
import { Search, SlidersHorizontal } from 'lucide-react'
import Link from 'next/link'
import { HelpLink } from '@/components/HelpLink'

const HELP: Record<string, string> = { Opportunities: 'bookings', 'Client issues': 'issues', Tasks: 'tasks', 'Destination bulletin': 'bulletin', Bulletin: 'bulletin' }
import { useId, useState } from 'react'

/**
 * The same top bar on every list: search, a filter icon that opens the filter panel, and the "new" button.
 * One GET form holds the search and every filter field, so pressing Enter or Apply applies them together.
 */
export function ListToolbar({ title, action, q, searchLabel, placeholder, activeFilters = 0, hidden = {}, newButton, children }: {
  /** Leave out when the page already shows its own title. */
  title?: string; action: string; q?: string; searchLabel: string; placeholder: string; activeFilters?: number
  hidden?: Record<string, string | undefined>; newButton?: React.ReactNode; children?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <form method="get" action={action} role="search" aria-label={searchLabel}>
      {Object.entries(hidden).map(([k, v]) => v ? <input key={k} type="hidden" name={k} value={v} /> : null)}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {title && <h1 className="page-title">{title} {HELP[title] && <HelpLink topic={HELP[title]} label={title} />}</h1>}
        <div className="ml-auto flex w-full max-w-full items-center gap-2 sm:w-[26rem] lg:w-[34rem]">
          <div className="relative grow">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input name="q" type="search" defaultValue={q} placeholder={placeholder} aria-label={searchLabel} aria-keyshortcuts="/" title="Press / to search" className="input !min-h-10 !pl-9 md:!pr-10" />
            <kbd aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden md:inline chip !py-0 font-mono">/</kbd>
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
      </div>
      {children && <div id={id} hidden={!open} className="card card-strong mt-3 p-4">{children}</div>}
    </form>
  )
}

export function FilterGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-x-5 gap-y-4 grid-cols-2 md:grid-cols-4 lg:grid-cols-6 items-end">{children}</div>
}

/** A named set of related filters, so each label reads with its own box and the panel scans by topic. */
export function FilterGroup({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <fieldset className={`grid content-start gap-2 min-w-0 ${className}`}>
      <legend className="tile-label pb-2">{title}</legend>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3 items-end">{children}</div>
    </fieldset>
  )
}

/** Label sits tight on its box; a filter that is set gets an accent border so the active ones stand out. */
export function FilterSelect({ name, label, value, options, blank = 'Any', className = '' }: { name: string; label: string; value?: string; options: readonly (readonly [string, string])[]; blank?: string | null; className?: string }) {
  const id = `f-${name}`
  return (
    <div className={className}>
      <label className="filter-label" htmlFor={id}>{label}</label>
      <select key={value ?? ''} id={id} name={name} defaultValue={value ?? ''} className={`input ${value && blank !== null ? 'filter-on' : ''}`}>
        {blank !== null && <option value="">{blank}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )
}

/** Two date boxes under one label: a trip start range. */
export function FilterDateRange({ label, from, to, className = '' }: { label: string; from?: string; to?: string; className?: string }) {
  return (
    <div role="group" aria-labelledby="f-range" className={className}>
      <span id="f-range" className="filter-label">{label}</span>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <input key={`from${from ?? ''}`} id="from" type="date" name="from" aria-label={`${label}: from`} defaultValue={from} className={`input ${from ? 'filter-on' : ''}`} />
        <span aria-hidden className="text-muted text-sm">to</span>
        <input key={`to${to ?? ''}`} id="to" type="date" name="to" aria-label={`${label}: to`} defaultValue={to} className={`input ${to ? 'filter-on' : ''}`} />
      </div>
    </div>
  )
}

export function NewButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} data-new className="btn btn-primary !min-h-10 shrink-0" aria-label={label} title={`${label} (N)`} aria-keyshortcuts="n">
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      <span className="hidden sm:inline">{label}</span>
    </Link>
  )
}
