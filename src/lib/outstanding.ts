import { daysBetween } from './dates'
import { CHECKLIST, defaultStatus, isCurrent, isOpenItem, ITEM_TODO, type Leads, MILESTONES, SUPPLIER_STATUS } from './domain'
import type { Booking } from './types'

export type Outstanding = { key: string; label: string; due: boolean }

type Input = Pick<Booking, 'vt_ref' | 'trip_start_date' | 'status' | 'checklist_items' | 'addons' | 'cs_followup'> &
  Partial<Record<(typeof MILESTONES)[number]['key'], string | null>>

/**
 * FR-023: everything still open on a booking, worded as a job to do ("Send the welcome letter"). `due` = inside its lead time
 * before the trip (FR-024); `leads` = admin settings. A supplier item that is part way says where it stands: "Confirm hotel reservation (almost complete)".
 */
export function outstandingItems(b: Input, today: string, leads: Leads = {}): Outstanding[] {
  const days = daysBetween(today, b.trip_start_date)
  const due = (lead: number, key?: string) => { const l = (key ? leads[key] : undefined) ?? lead; return l === 0 || days <= l }
  const out: Outstanding[] = []
  if (!b.vt_ref) out.push({ key: 'vt_ref', label: ITEM_TODO.vt_ref, due: true })
  for (const c of CHECKLIST) {
    const s = b.checklist_items.find((i) => i.item === c.key)?.status ?? defaultStatus(c.kind)
    if (isOpenItem(c.kind, s)) out.push({ key: c.key, label: s === 'not_done' || s === 'pending_confirmation' ? c.todo : `${c.todo} (${(SUPPLIER_STATUS[s as keyof typeof SUPPLIER_STATUS] ?? s).toLowerCase()})`, due: due(c.lead, c.key) })
  }
  for (const m of MILESTONES) {
    if ('lead' in m && !b[m.key]) out.push({ key: m.key, label: m.todo, due: due(m.lead, m.key) })
  }
  for (const a of b.addons) if (a.state === 'requested') out.push({ key: 'addon:' + a.id, label: `Confirm add-on: ${a.name}`, due: true })
  if (b.cs_followup?.trim()) out.push({ key: 'cs_followup', label: ITEM_TODO.cs_followup, due: true })
  return out
}

/**
 * One urgency rule for the whole app: orange means "due, and the trip starts within 14 days". Earlier due items are
 * neutral (due, not late). Trips already under way are not urgent here, matching Needs attention, which skips them.
 */
export const URGENT_DAYS = 14
export const isUrgent = (tripStart: string, today: string) => { const d = daysBetween(today, tripStart); return d >= 0 && d <= URGENT_DAYS }

/** A trip that has not started yet, Open or WON, with at least one due item. */
export const needsAttention = (b: Input, today: string, leads: Leads = {}) =>
  isCurrent(b.status) && b.trip_start_date >= today && outstandingItems(b, today, leads).some((o) => o.due)

export const paymentState = (b: Pick<Booking, 'deposit_paid' | 'paid_in_full'>) =>
  b.paid_in_full ? 'paid_in_full' : b.deposit_paid ? 'deposit_paid' : 'awaiting_deposit'

/** FR-I15: the PAX count from Insightly and the traveller list should agree. Null when they do, or no count is known. */
export function paxWarning(b: Pick<Booking, 'pax_count' | 'travellers'>): string | null {
  if (!b.pax_count || b.pax_count === b.travellers.length) return null
  return `Passenger count is ${b.pax_count} but ${b.travellers.length} traveller${b.travellers.length === 1 ? ' is' : 's are'} listed`
}

/** FR-019: trip codes end in the start date (ESC1SL_2027.09.02). Null when it matches, or the code carries no date. */
export function tripCodeDateWarning(b: Pick<Booking, 'trip_code' | 'trip_start_date'>): string | null {
  const m = /(\d{4})[.\-/](\d{2})[.\-/](\d{2})(?!\d)/.exec(b.trip_code ?? '')
  if (!m) return null
  const inCode = `${m[1]}-${m[2]}-${m[3]}`
  return inCode === b.trip_start_date ? null : `The trip code says ${m[3]}.${m[2]}.${m[1]} but the trip starts on another date`
}
