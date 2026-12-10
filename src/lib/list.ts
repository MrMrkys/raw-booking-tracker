import { daysBetween } from './dates'
import { isCurrent, type Leads, type ViewKey } from './domain'
import { needsAttention, outstandingItems, paxWarning, paymentState } from './outstanding'
import type { Booking } from './types'

export type ListParams = {
  q?: string; view?: ViewKey; route?: string; status?: string; sales?: string; ops?: string
  from?: string; to?: string; checklist?: string; payment?: string
  /** Data to fix rows on the dashboard: review, noops or pax. */
  fix?: string
  /** My bookings starts at today; "1" also lists trips that have already departed. */
  past?: string
}

const FILTER_KEYS = ['route', 'status', 'sales', 'ops', 'payment', 'checklist', 'from', 'to', 'fix'] as const

/** The filters that are set in a list address, without the view, search, month or page. */
export function pickFilters(p: Record<string, string | undefined>): Partial<Record<(typeof FILTER_KEYS)[number], string>> {
  return Object.fromEntries(FILTER_KEYS.flatMap((k) => (p[k] ? [[k, p[k]]] : [])))
}

/** Opening the list shows My bookings; a search or a filter looks across every booking unless a tab was chosen. */
export const defaultView = (q: string, filterCount: number): ViewKey => (q || filterCount ? 'all' : 'mine')

/**
 * FR-070..FR-072. Filters run in memory over the fetched bookings.
 * shortcut: fine up to a few thousand bookings (NFR-003); move to SQL when the list passes ~5,000.
 */
export function filterBookings(rows: Booking[], p: ListParams, ctx: { today: string; userId: string; leads?: Leads }): Booking[] {
  const terms = (p.q ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  // A blank form value means the default: Open and WON. The Insightly check view shows every status.
  const status = p.status || (p.view === 'insightly' ? 'any' : 'current')
  return rows
    .filter((b) => {
      if (status === 'current' ? !isCurrent(b.status) : status !== 'any' && b.status !== status) return false
      if (p.route && b.route_id !== p.route) return false
      if (p.sales && b.sales_agent_id !== p.sales) return false
      if (p.ops && b.ops_owner_id !== p.ops) return false
      if (p.from && b.trip_start_date < p.from) return false
      if (p.to && b.trip_start_date > p.to) return false
      if (p.payment && paymentState(b) !== p.payment) return false
      if (p.fix === 'review' && !b.needs_review) return false
      if (p.fix === 'noops' && b.ops_owner_id) return false
      if (p.fix === 'pax' && paxWarning(b) === null) return false
      if (p.checklist) {
        const open = outstandingItems(b, ctx.today, ctx.leads)
        if (p.checklist === 'outstanding' ? !open.length : !open.some((o) => o.key === p.checklist)) return false
      }
      if (p.view === 'attention' && !needsAttention(b, ctx.today, ctx.leads)) return false
      if (p.view === 'mine') {
        if (b.ops_owner_id !== ctx.userId && b.sales_agent_id !== ctx.userId) return false
        if (!p.past && b.trip_start_date < ctx.today) return false
      }
      if (p.view === 'next30') {
        const d = daysBetween(ctx.today, b.trip_start_date)
        if (d < 0 || d > 30) return false
      }
      if (p.view === 'awaiting' && paymentState(b) === 'paid_in_full') return false
      if (p.view === 'insightly' && b.source !== 'insightly') return false
      if (!terms.length) return true
      const hay = [b.vt_ref, ...b.extra_vt_refs, b.trip_code, b.opportunity_name, ...b.travellers.flatMap((t) => [t.first_name, t.surname])]
        .filter(Boolean).join(' ').toLowerCase()
      return terms.every((t) => hay.includes(t))
    })
    .sort((a, z) => p.view === 'insightly'
      ? String(z.created_at ?? '').localeCompare(String(a.created_at ?? '')) // newest arrival first
      : a.trip_start_date.localeCompare(z.trip_start_date) || a.id.localeCompare(z.id))
}
