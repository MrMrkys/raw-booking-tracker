import { daysBetween } from './dates'
import { CHECKLIST, MILESTONES } from './domain'
import type { Booking } from './types'

export type Outstanding = { key: string; label: string; due: boolean }

type Input = Pick<Booking, 'vt_ref' | 'trip_start_date' | 'status' | 'checklist_items' | 'addons' | 'manila_followup'> &
  Partial<Record<(typeof MILESTONES)[number]['key'], string | null>>

/** FR-023: everything still open on a booking. `due` = inside its lead time before the trip (FR-024). */
export function outstandingItems(b: Input, today: string): Outstanding[] {
  const days = daysBetween(today, b.trip_start_date)
  const due = (lead: number) => lead === 0 || days <= lead
  const out: Outstanding[] = []
  if (!b.vt_ref) out.push({ key: 'vt_ref', label: 'Awaiting VT reference', due: true })
  for (const c of CHECKLIST) {
    const s = b.checklist_items.find((i) => i.item === c.key)?.status ?? 'not_done'
    if (s === 'not_done') out.push({ key: c.key, label: c.label, due: due(c.lead) })
  }
  for (const m of MILESTONES) {
    if ('lead' in m && !b[m.key]) out.push({ key: m.key, label: m.label, due: due(m.lead) })
  }
  for (const a of b.addons) if (a.state === 'requested') out.push({ key: 'addon:' + a.id, label: `Add-on to confirm: ${a.name}`, due: true })
  if (b.manila_followup?.trim()) out.push({ key: 'manila_followup', label: 'Manila follow-up', due: true })
  return out
}

/** A trip that has not started yet, still active, with at least one due item. */
export const needsAttention = (b: Input, today: string) =>
  b.status === 'active' && b.trip_start_date >= today && outstandingItems(b, today).some((o) => o.due)

export const paymentState = (b: Pick<Booking, 'deposit_paid' | 'paid_in_full'>) =>
  b.paid_in_full ? 'paid_in_full' : b.deposit_paid ? 'deposit_paid' : 'awaiting_deposit'
