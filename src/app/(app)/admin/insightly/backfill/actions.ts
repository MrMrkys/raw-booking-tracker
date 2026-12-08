'use server'
import { serviceClient } from '@/lib/supabase/service'
import { destinationLabel } from '@/lib/destination'
import { insightlyGet } from '@/lib/insightly'
import { BACKFILL_PAGE as PAGE, BACKFILL_SINCE, backfillCandidates } from '@/lib/insightly-backfill'
import { auditDetail, syncOpportunity } from '@/lib/insightly-sync'
import { requirePerm } from '@/lib/session'

export type Scan = { found: { id: number; destination: string }[]; read: number; error?: string }

/** One page of opportunities changed in Insightly since BACKFILL_SINCE → the ones that would make a booking. Changes nothing. */
export async function scanPage(skip: number): Promise<Scan> {
  await requirePerm('admin.settings')
  const sb = serviceClient()
  try {
    const [page, { data: routes }, { data: known }, { data: people }] = await Promise.all([
      insightlyGet(`/Opportunities/Search?updated_after_utc=${encodeURIComponent(BACKFILL_SINCE)}&top=${PAGE}&skip=${skip}`) as Promise<Record<string, unknown>[]>,
      sb.from('routes').select('id,name,code_prefix,active,destination'),
      sb.from('bookings').select('insightly_id').not('insightly_id', 'is', null),
      sb.from('travellers').select('insightly_id').not('insightly_id', 'is', null),
    ])
    const linked = new Set([...(known ?? []), ...(people ?? [])].map((b) => Number(b.insightly_id)))
    // The label is made here: destination.ts reads cookies, so the client cannot import it.
    const found = backfillCandidates(page, routes ?? [], linked).map((f) => ({ ...f, destination: destinationLabel(f.destination).replace(/ Route$/, '') }))
    return { found, read: page.length }
  } catch (e) {
    return { found: [], read: 0, error: e instanceof Error ? e.message : 'Failed' }
  }
}

/** Imports a few opportunities through the same code as the webhook, one at a time so passengers of a group join one booking. */
export async function importBatch(ids: number[]): Promise<Record<string, number>> {
  await requirePerm('admin.settings')
  const sb = serviceClient()
  const counts: Record<string, number> = {}
  for (const id of ids.slice(0, 10)) {
    try {
      const { result, ...detail } = auditDetail(await syncOpportunity(sb, id))
      counts[result] = (counts[result] ?? 0) + 1
      await sb.from('audit_events').insert({ event_type: 'insightly_intake', detail: { opportunity: id, result, via: 'backfill', ...detail } })
    } catch (e) {
      counts.failed = (counts.failed ?? 0) + 1
      await sb.from('audit_events').insert({ event_type: 'insightly_intake', detail: { opportunity: id, result: 'failed', via: 'backfill', error: e instanceof Error ? e.message : 'unknown' } })
    }
  }
  return counts
}
