'use server'
import { revalidatePath } from 'next/cache'
import { serviceClient } from '@/lib/supabase/service'
import { backfillRow, pickOpportunity, type EndResult } from '@/lib/end-date-backfill'
import { requirePerm } from '@/lib/session'

const BATCH = 16
const PARALLEL = 4
export type EndCounts = Partial<Record<EndResult | 'failed' | 'no_link', number>>
type Booking = { id: string; insightly_id: number | null; trip_start_date: string; travellers: { is_lead: boolean; insightly_id: number | null }[] }

async function inParallel<T>(items: T[], fn: (t: T) => Promise<void>) {
  const queue = [...items]
  await Promise.all(Array.from({ length: PARALLEL }, async () => { for (let t = queue.shift(); t; t = queue.shift()) await fn(t) }))
}

/** Next batch of bookings without an end date, read from Insightly. Dry never writes. The page repeats the call until cursor is null. */
export async function endDatesNext(cursor: string | null, dry: boolean): Promise<{ counts: EndCounts; cursor: string | null; error?: string }> {
  await requirePerm('admin.settings')
  const sb = serviceClient()
  let q = sb.from('bookings').select('id,insightly_id,trip_start_date,travellers(is_lead,insightly_id)').is('trip_end_date', null).not('trip_start_date', 'is', null).order('id').limit(BATCH)
  if (cursor) q = q.gt('id', cursor)
  const { data, error } = await q
  if (error) return { counts: {}, cursor: null, error: error.message }
  const rows = (data ?? []) as unknown as Booking[]
  const counts: EndCounts = {}
  const tally = (k: keyof EndCounts) => { counts[k] = (counts[k] ?? 0) + 1 }
  await inParallel(rows, async (b) => {
    const opp = pickOpportunity(b)
    if (opp === null) return tally('no_link')
    try { tally(await backfillRow(sb, { booking_id: b.id, opportunity_id: opp.id, trip_start_date: b.trip_start_date, via: opp.via }, dry)) } catch { tally('failed') }
  })
  if (!dry) await sb.from('audit_events').insert({ event_type: 'insightly_end_dates', detail: { rows: rows.length, ...counts } })
  revalidatePath('/admin/insightly')
  return { counts, cursor: rows.length < BATCH ? null : rows[rows.length - 1].id }
}
