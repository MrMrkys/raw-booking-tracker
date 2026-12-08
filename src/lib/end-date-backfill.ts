import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchOpportunity, ownedFields, type Fetched } from './insightly'
import { flag } from './insightly-sync'

export type EndRow = { booking_id: string; opportunity_id: number; trip_start_date: string }
export type EndResult = 'filled' | 'would_fill' | 'blank' | 'before_start' | 'unchanged'

// Compared against the tracker's own start date; only the end-date check is kept (ownedFields may raise unrelated ones).
export function endDateFor(x: Fetched, start: string): { end: string | null; check: string | null } {
  const o = ownedFields({ ...x, flat: { ...x.flat, OPPORTUNITY_FIELD_3: start } }, [])
  return { end: (o.booking.trip_end_date as string | undefined) ?? null, check: o.checks.find(c => /end date/.test(c)) ?? null }
}

export const pickOpportunity = (b: { insightly_id: number | null; travellers: { is_lead: boolean; insightly_id: number | null }[] }): number | null =>
  b.insightly_id ?? b.travellers.find(t => t.is_lead)?.insightly_id ?? null

export async function backfillRow(sb: SupabaseClient, row: EndRow, dry: boolean, fetch: (id: number) => Promise<Fetched> = fetchOpportunity): Promise<EndResult> {
  const { end, check } = endDateFor(await fetch(row.opportunity_id), row.trip_start_date)
  if (check) {
    if (!dry) await flag(sb, row.booking_id, [check])
    return 'before_start'
  }
  if (!end) return 'blank'
  if (dry) return 'would_fill'
  const { data, error } = await sb.rpc('apply_insightly_update', { p_booking: row.booking_id, p_patch: { trip_end_date: end }, p_lead: {} })
  if (error) throw new Error(error.message)
  return (data as string[] | null)?.includes('trip_end_date') ? 'filled' : 'unchanged'
}
