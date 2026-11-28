import type { SupabaseClient } from '@supabase/supabase-js'
import { crmUrl, fetchOpportunity, mapOpportunity, ownedFields, updateChecks, type Fetched } from './insightly'

export type SyncResult =
  | { status: 'created'; booking: string }
  | { status: 'updated' | 'unchanged' | 'would_update'; booking: string; fields: string[]; checks: string[] }
  | { status: 'skipped'; reason: string }
  | { status: 'dry-run'; booking: Record<string, unknown>; traveller: Record<string, unknown>; note: string }

/** Updates to existing bookings are applied only when INSIGHTLY_SYNC_UPDATES=on. Anything else (unset, "dry") logs the
 *  patch it would apply and changes nothing, so the first days can be reviewed in the audit log (spec 004 rollout). */
export const updatesOn = () => (process.env.INSIGHTLY_SYNC_UPDATES ?? '').trim().toLowerCase() === 'on'

const now = () => new Date()

/** One opportunity, from the webhook or the sweep: create a booking, link a legacy one by VT reference, or update. */
export async function syncOpportunity(sb: SupabaseClient, id: number, opts: { dry?: boolean; fetched?: Fetched } = {}): Promise<SyncResult> {
  const [{ data: routes }, { data: users }, x] = await Promise.all([
    sb.from('routes').select('id,name,code_prefix,active'),
    sb.from('app_users').select('id,email,role,active'),
    opts.fetched ? Promise.resolve(opts.fetched) : fetchOpportunity(id),
  ])
  let { data: cur } = await sb.from('bookings').select('id,status,deposit_paid,route_id,vt_ref').eq('insightly_id', id).maybeSingle()

  // A booking from the old sheets has no Insightly number: link it by VT reference and flag it (owner, 28 Nov).
  let linked = false
  if (!cur) {
    const vt = String(x.flat.VT_reference__c ?? x.flat.VT_reference___c ?? '').trim()
    if (vt) {
      const { data: legacy } = await sb.from('bookings').select('id,status,deposit_paid,route_id,vt_ref,insightly_id').ilike('vt_ref', vt).is('insightly_id', null).maybeSingle()
      if (legacy) {
        cur = legacy
        linked = true
      }
    }
  }

  if (!cur) {
    const m = mapOpportunity(x.flat, x.contact, x.ownerEmail, routes ?? [], users ?? [], now(), x.agency)
    if ('skip' in m) return { status: 'skipped', reason: m.skip }
    if (opts.dry) return { status: 'dry-run', booking: m.booking, traveller: m.traveller, note: m.note }
    const { data: row, error } = await sb.from('bookings').insert(m.booking).select('id').single()
    if (error) {
      if (error.code === '23505') return { status: 'skipped', reason: 'duplicate' }
      throw new Error(error.message)
    }
    await sb.from('travellers').insert({ ...m.traveller, booking_id: row.id })
    await sb.from('notes').insert({ booking_id: row.id, category: 'general', body: m.note })
    // Records what Insightly sent, so later admin edits are kept until Insightly changes the field (FR-009a).
    const o = ownedFields(x, users ?? [])
    await sb.rpc('apply_insightly_update', { p_booking: row.id, p_patch: o.booking, p_lead: o.lead })
    return { status: 'created', booking: row.id }
  }

  const o = ownedFields(x, users ?? [])
  let vtTaken = false
  if (o.booking.vt_ref && String(o.booking.vt_ref).toLowerCase() !== String(cur.vt_ref ?? '').toLowerCase()) {
    const { data: other } = await sb.from('bookings').select('id').ilike('vt_ref', String(o.booking.vt_ref)).neq('id', cur.id).limit(1)
    vtTaken = !!other?.length
  }
  const u = updateChecks(x.flat, o, cur, routes ?? [], vtTaken)
  const state = String(o.booking.status ?? '')
  const closing = ['lost', 'abandoned', 'suspended'].includes(state) && cur.status !== state

  if (opts.dry || !updatesOn()) {
    return { status: 'would_update', booking: cur.id, fields: Object.keys(u.booking).concat(Object.keys(o.lead).map((k) => `lead.${k}`)), checks: u.checks }
  }
  if (linked) {
    await sb.from('bookings').update({ insightly_id: id, insightly_url: `${crmUrl()}/details/Opportunity/${id}` }).eq('id', cur.id)
    u.checks.unshift(`linked to Insightly opportunity ${id} by VT reference`)
  }
  const { data: changed, error } = await sb.rpc('apply_insightly_update', { p_booking: cur.id, p_patch: u.booking, p_lead: o.lead })
  if (error) throw new Error(error.message)
  const fields = (changed as string[] | null) ?? []
  const notes: string[] = []
  if (closing && fields.includes('status')) {
    const reason = String(x.flat.STATE_REASON ?? '').trim()
    notes.push(`Insightly set this booking to ${state.toUpperCase()}${reason ? `. Reason in Insightly: ${reason}` : ''}.`)
  }
  // Only flag what is new: a check that was already raised and still holds would otherwise be repeated on every save.
  const fresh = fields.length || linked ? u.checks : []
  if (fresh.length) notes.push(`From Insightly, please check: ${fresh.join('; ')}.`)
  if (fresh.length) await sb.from('bookings').update({ needs_review: true }).eq('id', cur.id)
  for (const body of notes) await sb.from('notes').insert({ booking_id: cur.id, category: 'general', body })
  return { status: fields.length ? 'updated' : 'unchanged', booking: cur.id, fields, checks: u.checks }
}

/** What goes into the audit log for one result: never client data, only ids, field names and reasons. */
export function auditDetail(r: SyncResult): { result: string } & Record<string, unknown> {
  switch (r.status) {
    case 'created': return { result: 'created', booking: r.booking }
    case 'skipped': return { result: 'skipped', reason: r.reason }
    case 'dry-run': return { result: 'dry_run' }
    default: return { result: r.status, booking: r.booking, fields: r.fields, checks: r.checks.length }
  }
}
