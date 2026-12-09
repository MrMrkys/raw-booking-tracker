import type { DestinationId } from './destination'
import type { Leads } from './domain'
import { filterBookings, type ListParams } from './list'
import type { Booking } from './types'

export const SERIES: readonly string[] = [
  'var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)',
]

// Largest first; the first 8 get a colour, the rest collapse into one "other" group.
export function assignSeries<T extends { key: string; n: number }>(
  items: T[],
): { shown: (T & { colour: string })[]; other: { n: number; count: number } | null } {
  const ranked = items.filter((i) => i.n > 0).sort((a, b) => b.n - a.n)
  const shown = ranked.slice(0, SERIES.length).map((item, i) => ({ ...item, colour: SERIES[i] }))
  const rest = ranked.slice(SERIES.length)
  const other = rest.length ? { n: rest.reduce((sum, i) => sum + i.n, 0), count: rest.length } : null
  return { shown, other }
}

export type Scope = 'all' | 'one'

/** What a chart series stands for: destinations in the All view, routes within one destination. */
export const groupKeyOf = (b: Booking, scope: Scope): string => (scope === 'all' ? b.destination : b.route_id)

/** Junk values fall back to the one chosen destination. */
export const parseScope = (v: string | undefined): Scope => (v === 'all' ? 'all' : 'one')

/** A dashboard link carrying only the state that is set, so the scope survives every click on the page. */
export function dashHref(p: { range?: string; map?: string; region?: string; q?: string; scope?: Scope }): string {
  const q = new URLSearchParams()
  for (const k of ['range', 'map', 'region', 'q'] as const) if (p[k]) q.set(k, p[k])
  if (p.scope === 'all') q.set('scope', 'all')
  const s = q.toString()
  return s ? `/dashboard?${s}` : '/dashboard'
}

const LINK_KEYS = ['view', 'from', 'to', 'route', 'payment', 'checklist', 'fix'] as const

/** dest opens the list on that one destination (and takes the place of dest=all). */
export function listHref(params: ListParams, scope: Scope, dest?: DestinationId): string {
  const q = new URLSearchParams()
  for (const k of LINK_KEYS) if (params[k]) q.set(k, params[k])
  if (dest) q.set('dest', dest)
  else if (scope === 'all') q.set('dest', 'all')
  return `/bookings?${q}`
}

/** A dashboard number and the list it opens, counted with the list's own filter so they always agree. */
export function linked(rows: Booking[], params: ListParams, ctx: { today: string; userId: string; leads?: Leads }, scope: Scope): { n: number; href: string } {
  return { n: filterBookings(rows, params, ctx).length, href: listHref(params, scope) }
}
