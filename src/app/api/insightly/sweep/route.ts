import { createHash, timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { createGate, flattenOpportunity, insightlyGet } from '@/lib/insightly'
import { auditDetail, syncOpportunity, updatesOn } from '@/lib/insightly-sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
/** Opportunities handled per run, so one run stays inside the time limit. The rest wait for the next run. */
const PER_RUN = 40
/** Overlap with the previous run, so an edit saved while it ran is not missed. */
const OVERLAP_MS = 10 * 60_000

type Row = Record<string, unknown>
async function changedSince(object: 'Opportunities' | 'Contacts', since: string): Promise<Row[]> {
  const out: Row[] = []
  for (let skip = 0; skip < 2000; skip += 500) {
    const page = (await insightlyGet(`/${object}/Search?updated_after_utc=${encodeURIComponent(since)}&top=500&skip=${skip}`)) as Row[]
    out.push(...page)
    if (page.length < 500) break
  }
  return out.sort((a, b) => String(a.DATE_UPDATED_UTC ?? '').localeCompare(String(b.DATE_UPDATED_UTC ?? '')))
}

/** FR-002: catch-up sweep, called by Vercel Cron (vercel.json). Applies opportunities and contacts changed in Insightly
 *  since the last finished run through the same code as the webhook. Read-only towards Insightly. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const serviceKey = process.env.APP_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret || !serviceKey || !process.env.INSIGHTLY_API_KEY) return NextResponse.json({ error: 'Sweep is not configured' }, { status: 503 })
  if (!same(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return NextResponse.json({ error: 'Not allowed' }, { status: 401 })

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, { auth: { persistSession: false } })
  const startedAt = new Date()
  const { data: state } = await sb.from('insightly_sync_state').select('last_swept_at').maybeSingle()
  // First run: look back one day.
  const since = new Date(Date.parse(state?.last_swept_at ?? new Date(Date.now() - 86_400_000).toISOString()) - OVERLAP_MS).toISOString()
  const counts: Record<string, number> = {}
  const tally = (k: string) => { counts[k] = (counts[k] ?? 0) + 1 }

  try {
    const [opps, contacts, { data: routes }, { data: known }, { data: knownPeople }] = await Promise.all([
      changedSince('Opportunities', since), changedSince('Contacts', since),
      sb.from('routes').select('id,name,code_prefix,active'),
      sb.from('bookings').select('insightly_id').not('insightly_id', 'is', null),
      // Each passenger has their own opportunity (one booking can hold several).
      sb.from('travellers').select('insightly_id').not('insightly_id', 'is', null),
    ])
    const linked = new Set([...(known ?? []), ...(knownPeople ?? [])].map((b) => Number(b.insightly_id)))

    // Opportunities with a booking, or that would create one. Others (non-Camino, old enquiries) are not read further.
    const todo: { id: number; updated: string }[] = []
    for (const o of opps) {
      const id = Number(o.OPPORTUNITY_ID)
      if (!id) continue
      if (linked.has(id) || !('skip' in createGate(flattenOpportunity(o), routes ?? []))) todo.push({ id, updated: String(o.DATE_UPDATED_UTC ?? '') })
      else tally('not_relevant')
    }
    // A contact edit (dietary, medical, name) reaches every booking whose opportunity links that contact.
    for (const c of contacts) {
      try {
        const raw = (await insightlyGet(`/Contacts/${c.CONTACT_ID}/Links`)) as Row[] | { LINKS?: Row[] }
        for (const l of Array.isArray(raw) ? raw : raw.LINKS ?? []) {
          const oid = Number(l.OPPORTUNITY_ID ?? (String(l.LINK_OBJECT_NAME ?? '').toLowerCase() === 'opportunity' ? l.LINK_OBJECT_ID : 0))
          if (oid && linked.has(oid) && !todo.some((t) => t.id === oid)) todo.push({ id: oid, updated: String(c.DATE_UPDATED_UTC ?? '') })
        }
      } catch { tally('contact_failed') }
    }
    todo.sort((a, b) => a.updated.localeCompare(b.updated))

    const batch = todo.slice(0, PER_RUN)
    for (const t of batch) {
      try {
        const r = await syncOpportunity(sb, t.id)
        const { result, ...detail } = auditDetail(r)
        tally(result)
        if (result !== 'unchanged') await sb.from('audit_events').insert({ event_type: 'insightly_intake', detail: { opportunity: t.id, result, via: 'sweep', ...detail } })
      } catch (e) {
        tally('failed')
        await sb.from('audit_events').insert({ event_type: 'insightly_intake', detail: { opportunity: t.id, result: 'failed', via: 'sweep', error: e instanceof Error ? e.message : 'unknown' } })
      }
    }
    // When work is left over, the next run starts from the last item done; otherwise from this run's start.
    const done = todo.length > PER_RUN ? batch[batch.length - 1].updated || startedAt.toISOString() : startedAt.toISOString()
    const result = { checked: opps.length, contacts: contacts.length, handled: batch.length, left: todo.length - batch.length, updates: updatesOn() ? 'on' : 'dry', ...counts }
    await sb.from('insightly_sync_state').update({ last_swept_at: done, last_result: { at: new Date().toISOString(), ...result } }).eq('id', true)
    await sb.from('audit_events').insert({ event_type: 'insightly_sweep', detail: result })
    return NextResponse.json({ ok: true, ...result })
  } catch (e) {
    const error = e instanceof Error ? e.message : 'unknown'
    await sb.from('insightly_sync_state').update({ last_result: { at: new Date().toISOString(), failed: error } }).eq('id', true)
    await sb.from('audit_events').insert({ event_type: 'insightly_sweep', detail: { failed: error } })
    return NextResponse.json({ error: 'Sweep failed' }, { status: 500 })
  }
}
