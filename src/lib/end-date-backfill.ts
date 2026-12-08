import type { SupabaseClient } from '@supabase/supabase-js'
import { endBeforeStart, endDateOf, flattenOpportunity, insightlyGet, startDateOf, type Fetched } from './insightly'
import { flag, flagNote } from './insightly-sync'

export type EndRow = { booking_id: string; opportunity_id: number; trip_start_date: string; via: 'booking' | 'traveller' }
export type EndResult = 'filled' | 'would_fill' | 'blank' | 'before_start' | 'start_differs' | 'unchanged'

/** One Insightly call: the fill only needs the opportunity itself, not its contact, user or agency. */
const fetchFlat = async (id: number): Promise<Fetched> =>
  ({ flat: flattenOpportunity((await insightlyGet(`/Opportunities/${id}`)) as Record<string, unknown>), contact: null, ownerEmail: null, agency: null })

/** Compared against the tracker's own start date, not Insightly's. */
export function endDateFor(x: Fetched, start: string): { end: string | null; check: string | null } {
  const end = endDateOf(x.flat)
  return end && end < start ? { end: null, check: endBeforeStart(end, start) } : { end, check: null }
}

export function pickOpportunity(b: { insightly_id: number | null; travellers: { is_lead: boolean; insightly_id: number | null }[] }): { id: number; via: 'booking' | 'traveller' } | null {
  if (b.insightly_id != null) return { id: b.insightly_id, via: 'booking' }
  const lead = b.travellers.find(t => t.is_lead)?.insightly_id
  return lead != null ? { id: lead, via: 'traveller' } : null
}

export async function backfillRow(sb: SupabaseClient, row: EndRow, dry: boolean, fetch: (id: number) => Promise<Fetched> = fetchFlat): Promise<EndResult> {
  const x = await fetch(row.opportunity_id)
  // A lead traveller's own opportunity may be another trip: only used when its start (blank counts as different) matches.
  if (row.via === 'traveller' && startDateOf(x.flat) !== row.trip_start_date) return 'start_differs'
  const { end, check } = endDateFor(x, row.trip_start_date)
  if (check) {
    if (!dry) {
      const { data } = await sb.from('notes').select('id').eq('booking_id', row.booking_id).eq('body', flagNote([check])).limit(1)
      if (!data?.length) await flag(sb, row.booking_id, [check])
    }
    return 'before_start'
  }
  if (!end) return 'blank'
  if (dry) return 'would_fill'
  const { data, error } = await sb.rpc('apply_insightly_update', { p_booking: row.booking_id, p_patch: { trip_end_date: end }, p_lead: {} })
  if (error) throw new Error(error.message)
  return (data as string[] | null)?.includes('trip_end_date') ? 'filled' : 'unchanged'
}
