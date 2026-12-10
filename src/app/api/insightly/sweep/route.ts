import { createHash, timingSafeEqual } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { createGate, flattenOpportunity, insightlyGet } from '@/lib/insightly'
import { auditDetail, syncOpportunity, updatesOn } from '@/lib/insightly-sync'
import { workThrough } from '@/lib/sweep'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
/** Stop taking new work after this long. The rest of maxDuration covers one slow item (15 s per Insightly call) and saving. */
const BUDGET_MS = 200_000

type Row = Record<string, unknown>
const isRateLimit = (e: unknown) => e instanceof Error && e.message.startsWith('Insightly 429')

async function changedSince(object: 'Opportunities' | 'Contacts', since: string): Promise<Row[]> {
  const out: Row[] = []
  for (let skip = 0; ; skip += 500) {
    const page = (await insightlyGet(`/${object}/Search?updated_after_utc=${encodeURIComponent(since)}&top=500&skip=${skip}`)) as Row[]
    out.push(...page)
    if (page.length < 500) break
  }
  return out.sort((a, b) => String(a.DATE_UPDATED_UTC ?? '').localeCompare(String(b.DATE_UPDATED_UTC ?? '')))
}

/** Every Insightly number in the tracker. PostgREST returns at most 1,000 rows per request. */
async function linkedIds(sb: SupabaseClient, table: 'bookings' | 'travellers'): Promise<number[]> {
  const out: number[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select('insightly_id').not('insightly_id', 'is', null).order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...data.map((b) => Number(b.insightly_id)))
    if (data.length < 1000) return out
  }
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
  const since = new Date(state?.last_swept_at ?? Date.now() - 86_400_000).toISOString()
  const counts: Record<string, number> = {}
  const tally = (k: string) => { counts[k] = (counts[k] ?? 0) + 1 }

  try {
    const [opps, contacts, { data: routes, error: routesError }, known, knownPeople] = await Promise.all([
      changedSince('Opportunities', since), changedSince('Contacts', since),
      sb.from('routes').select('id,name,code_prefix,active'),
      linkedIds(sb, 'bookings'),
      // Each passenger has their own opportunity (one booking can hold several).
      linkedIds(sb, 'travellers'),
    ])
    if (routesError) throw new Error(routesError.message)
    const linked = new Set([...known, ...knownPeople])

    // Opportunities with a booking, or that would create one. Others (non-Camino, old enquiries) are not read further.
    const todo: { id: number; contact?: boolean; updated: string }[] = []
    for (const o of opps) {
      const id = Number(o.OPPORTUNITY_ID)
      if (!id) continue
      if (linked.has(id) || !('skip' in createGate(flattenOpportunity(o), routes))) todo.push({ id, updated: String(o.DATE_UPDATED_UTC ?? '') })
      else tally('not_relevant')
    }
    for (const c of contacts) todo.push({ id: Number(c.CONTACT_ID), contact: true, updated: String(c.DATE_UPDATED_UTC ?? '') })
    // Oldest first, opportunities and contacts together: one saved time then covers both.
    todo.sort((a, b) => a.updated.localeCompare(b.updated))

    const synced = new Set<number>()
    /** False when Insightly's request limit is reached: the run stops and the next one starts here. */
    const sync = async (id: number): Promise<boolean> => {
      if (synced.has(id)) return true
      try {
        const r = await syncOpportunity(sb, id)
        synced.add(id)
        const { result, ...detail } = auditDetail(r)
        tally(result)
        if (result !== 'unchanged') await sb.from('audit_events').insert({ event_type: 'insightly_intake', detail: { opportunity: id, result, via: 'sweep', ...detail } })
      } catch (e) {
        if (isRateLimit(e)) return false
        tally('failed')
        await sb.from('audit_events').insert({ event_type: 'insightly_intake', detail: { opportunity: id, result: 'failed', via: 'sweep', error: e instanceof Error ? e.message : 'unknown' } })
      }
      return true
    }
    /** A contact edit (dietary, medical, name) reaches every booking whose opportunity links that contact. */
    const syncContact = async (id: number): Promise<boolean> => {
      let links: Row[]
      try {
        const raw = (await insightlyGet(`/Contacts/${id}/Links`)) as Row[] | { LINKS?: Row[] }
        links = Array.isArray(raw) ? raw : raw.LINKS ?? []
      } catch (e) {
        if (isRateLimit(e)) return false
        tally('contact_failed')
        return true
      }
      for (const l of links) {
        const oid = Number(l.OPPORTUNITY_ID ?? (String(l.LINK_OBJECT_NAME ?? '').toLowerCase() === 'opportunity' ? l.LINK_OBJECT_ID : 0))
        if (oid && linked.has(oid) && !(await sync(oid))) return false
      }
      return true
    }

    const { done, cursor } = await workThrough(todo, {
      since, startedAt, outOfTime: () => Date.now() - startedAt.getTime() > BUDGET_MS,
      handle: (t) => (t.contact ? syncContact(t.id) : sync(t.id)),
      save: async (c) => { await sb.from('insightly_sync_state').update({ last_swept_at: c }).eq('id', true) },
    })
    const result = { checked: opps.length, contacts: contacts.length, handled: done, left: todo.length - done, updates: updatesOn() ? 'on' : 'dry', ...counts }
    await sb.from('insightly_sync_state').update({ last_swept_at: cursor, last_result: { at: new Date().toISOString(), ...result } }).eq('id', true)
    await sb.from('audit_events').insert({ event_type: 'insightly_sweep', detail: result })
    return NextResponse.json({ ok: true, ...result })
  } catch (e) {
    const error = e instanceof Error ? e.message : 'unknown'
    await sb.from('insightly_sync_state').update({ last_result: { at: new Date().toISOString(), failed: error } }).eq('id', true)
    await sb.from('audit_events').insert({ event_type: 'insightly_sweep', detail: { failed: error } })
    return NextResponse.json({ error: 'Sweep failed' }, { status: 500 })
  }
}
