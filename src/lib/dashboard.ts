import type { DestinationId } from './destination'
import type { Leads } from './domain'
import { filterBookings, type ListParams } from './list'
import type { Booking } from './types'

const MAX_GROUPS = 8

// Largest first; the first 8 are listed, the rest collapse into one "other" group.
export function rankGroups<T extends { key: string; n: number }>(items: T[]): { shown: T[]; other: { n: number; count: number } | null } {
  const ranked = items.filter((i) => i.n > 0).sort((a, b) => b.n - a.n)
  const rest = ranked.slice(MAX_GROUPS)
  return { shown: ranked.slice(0, MAX_GROUPS), other: rest.length ? { n: rest.reduce((sum, i) => sum + i.n, 0), count: rest.length } : null }
}

export type Scope = 'all' | 'one'

/** What a departures group stands for: destinations in the All view, routes within one destination. */
export const groupKeyOf = (b: Booking, scope: Scope): string => (scope === 'all' ? b.destination : b.route_id)

/** Junk values fall back to the one chosen destination. */
export const parseScope = (v: string | undefined): Scope => (v === 'all' ? 'all' : 'one')

const DASH_VIEWS = ['attention', 'departures', 'payments', 'fix', 'map'] as const
export type DashView = (typeof DASH_VIEWS)[number]

/** The view in the address. Without one, a link that carries a view's own state (a map search, a chart range) opens that view; a plain visit opens the client map. */
export function parseDashView(p: Record<string, string | undefined>): DashView {
  return DASH_VIEWS.find((v) => v === p.view) ?? (p.range && !p.q && !p.map && !p.region ? 'departures' : 'map')
}

/** A dashboard link carrying only the state that is set, so the scope survives every click on the page. */
export function dashHref(p: { view?: DashView; range?: string; map?: string; q?: string; scope?: Scope }): string {
  const q = new URLSearchParams()
  for (const k of ['view', 'range', 'map', 'q'] as const) if (p[k]) q.set(k, p[k])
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
