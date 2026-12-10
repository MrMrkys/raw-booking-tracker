import Link from 'next/link'
import { plural } from '@/lib/format'

export type Sp = Record<string, string | undefined>
export const SIZE = 50 // rows on a page

/** A CS desk address; blank values are left out. */
export const csHref = (p: Sp) => `/cs?${new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1]))}`

/** A row of small filter pills. */
export function Pills({ label, items }: { label: string; items: { text: string; href: string; on: boolean; n?: number | null }[] }) {
  return (
    <nav aria-label={label} className="seg glass w-fit max-w-full overflow-x-auto [scrollbar-width:thin]">
      {items.map((i) => <Link key={i.text} href={i.href} scroll={false} prefetch={false} aria-current={i.on ? 'true' : undefined} className="seg-item">{i.text}{i.n != null && <span className="seg-count">{i.n.toLocaleString('en-AU')}</span>}</Link>)}
    </nav>
  )
}

export function LoadError({ what }: { what: string }) {
  return <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">Could not load {what}. Reload the page to try again.</p>
}

export function Pager({ page, total, what, href }: { page: number; total: number; what: string; href: (page: string) => string }) {
  const pages = Math.ceil(total / SIZE)
  if (!total) return null
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-end gap-3 text-sm">
      <span className="mr-auto text-muted">{plural(total, what).replace(String(total), total.toLocaleString('en-AU'))}</span>
      {pages > 1 && <>
        {page > 1 && <Link href={href(String(page - 1))} className="btn">Previous</Link>}
        <span>Page {page} of {pages}</span>
        {page < pages && <Link href={href(String(page + 1))} className="btn">Next</Link>}
      </>}
    </nav>
  )
}

/** An empty list: what to say, and a way out when filters are the reason. */
export function Empty({ cols, text, clear }: { cols: number; text: string; clear?: string }) {
  return <tr><td className="td empty" colSpan={cols}>{clear ? <><p>Nothing matches.</p><p><Link href={clear} className="underline text-accent">Clear filters</Link></p></> : text}</td></tr>
}

/** A text box that suggests the values already in use. */
export function Combo({ name, label, value, options, required, max = 100, placeholder }: { name: string; label: string; value?: string | null; options: string[]; required?: boolean; max?: number; placeholder?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} list={`${name}-list`} defaultValue={value ?? ''} required={required} maxLength={max} placeholder={placeholder} autoComplete="off" className="input" />
      <datalist id={`${name}-list`}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </div>
  )
}

export const asOptions = (v: string[]) => v.map((x) => [x, x] as const)
/** One sorted list from several. */
export const merge = (...v: (string[] | null | undefined)[]) => [...new Set(v.flatMap((x) => x ?? []))].sort((a, b) => a.localeCompare(b))
