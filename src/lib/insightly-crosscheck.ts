import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeFirstWalk, crmUrl, fetchOpportunity, ownedFields, realChanges, startDateOf, updateChecks, type Fetched } from './insightly'
import { syncOpportunity, updatesOn } from './insightly-sync'

/**
 * One-off cross-check of the bookings from the old sheets against Insightly (owner, 7 Dec 2026). Each row of
 * insightly_crosscheck is one traveller and the opportunity MJ mapped it to. Checking only reads Insightly and stores
 * what would change; Apply links the traveller and runs the normal sync, so the usual rules hold: Insightly wins on its
 * own fields, a blank never clears, the deposit date only fills a blank, and every change is in the booking's history.
 */
export type CrossRow = { traveller_id: string; booking_id: string; opportunity_id: number; booking_opp: boolean }
export type Diff = { field: string; app: string | null; insightly: string | null }
export type Checked = { diffs: Diff[]; checks: string[]; hold: string | null }
type Route = { id: string; name: string; code_prefix: string | null; active?: boolean }
type Agent = { id: string; email: string; role: string | null; active: boolean }
type Rec = Record<string, unknown>

const CLOSED = ['lost', 'abandoned', 'suspended']
/** Fields where the tracker's value is kept on Apply (owner, 7 Dec 2026): Insightly holds nicknames, the opportunity title
 *  as description, and relabelled dietary text. Insightly's value is still remembered, so a later sync only changes the
 *  field when Insightly itself changes it. */
export const KEEP = ['traveller.first_name', 'traveller.surname', 'trip_description', 'traveller.dietary_medical', 'vt_ref']
const NUMERIC = ['price_pp', 'discount_pp', 'pax_count']
/** A difference that is not applied: a kept field, or a price of 0 from Insightly. */
export const kept = (d: Diff) => KEEP.includes(d.field) || (d.field === 'price_pp' && Number(d.insightly) === 0)
const show = (v: unknown) => (v == null || v === '' ? null : String(v))

/** Pure: what applying this opportunity would change on the booking (lead's opportunity only) and on the traveller. */
export function compare(x: Fetched, booking: Rec, traveller: Rec, bookingOpp: boolean, routes: Route[], users: Agent[], vtTaken: boolean): Checked {
  const o = ownedFields(x, users)
  const holds: string[] = []
  const checks: string[] = []
  const diffs: Diff[] = []
  const early = beforeFirstWalk(startDateOf(x.flat))
  if (early) holds.push(early)
  const state = String(o.booking.status ?? '')
  if (bookingOpp) {
    const u = updateChecks(x.flat, o, booking as Parameters<typeof updateChecks>[2], routes, vtTaken)
    checks.push(...u.checks)
    for (const k of realChanges(u.booking, booking, (booking.insightly_values as Rec) ?? {})) diffs.push({ field: k, app: show(booking[k]), insightly: show(u.booking[k]) })
    // The mapping may point at another leg of the walk (e.g. a Part B), so a new trip or date waits for a person.
    if (diffs.some((d) => d.field === 'trip_code' || d.field === 'trip_start_date')) holds.push('Insightly has a different trip or start date')
    if (CLOSED.includes(state) && booking.status !== state) holds.push(`The opportunity is ${state.toUpperCase()} in Insightly`)
  } else {
    // Another passenger's opportunity: only their traveller fields change. A different trip means the mapping may be wrong.
    const trip = show(o.booking.trip_code)
    if (trip && booking.trip_code && trip !== booking.trip_code) holds.push(`Insightly trip is ${trip}, the booking is ${String(booking.trip_code)}`)
    if (CLOSED.includes(state)) holds.push(`This passenger's opportunity is ${state.toUpperCase()} in Insightly`)
  }
  for (const k of realChanges(o.lead, traveller, (traveller.insightly_values as Rec) ?? {})) diffs.push({ field: `traveller.${k}`, app: show(traveller[k]), insightly: show(o.lead[k]) })
  return { diffs, checks, hold: holds.length ? holds.join('; ') : null }
}

/** Reads one opportunity and its booking and traveller. Read-only everywhere. */
export async function checkRow(sb: SupabaseClient, row: CrossRow, routes: Route[], users: Agent[], fetch: (id: number) => Promise<Fetched> = fetchOpportunity): Promise<Checked> {
  const [{ data: b }, { data: t }] = await Promise.all([
    sb.from('bookings').select('*').eq('id', row.booking_id).maybeSingle(),
    sb.from('travellers').select('*').eq('id', row.traveller_id).maybeSingle(),
  ])
  if (!b || !t) return { diffs: [], checks: [], hold: 'The booking or traveller no longer exists' }
  const x = await fetch(Number(row.opportunity_id))
  const id = Number(row.opportunity_id)
  // Already in the tracker on its own (a duplicate booking made by the webhook), or on another traveller.
  const [{ data: ob }, { data: ot }] = await Promise.all([
    sb.from('bookings').select('id,vt_ref,trip_code').eq('insightly_id', id).neq('id', row.booking_id).limit(1),
    sb.from('travellers').select('id,booking_id').eq('insightly_id', id).neq('id', row.traveller_id).limit(1),
  ])
  let vtTaken = false
  const vt = show(x.flat.VT_reference__c ?? x.flat.VT_reference___c)
  if (row.booking_opp && vt && vt.toLowerCase() !== String(b.vt_ref ?? '').toLowerCase()) {
    const { data: other } = await sb.from('bookings').select('id').ilike('vt_ref', vt).neq('id', b.id).limit(1)
    vtTaken = !!other?.length
  }
  const r = compare(x, b, t, row.booking_opp, routes, users, vtTaken)
  const dup = ob?.[0] ? `Opportunity ${id} already has its own booking (${ob[0].vt_ref ?? 'no VT ref'}, ${ob[0].trip_code ?? ''}): a duplicate`
    : ot?.[0] ? `Opportunity ${id} is already on another traveller` : null
  if (dup) r.hold = r.hold ? `${dup}; ${r.hold}` : dup
  return r
}

/**
 * Links the traveller to its opportunity (the Travellers tab then links to Insightly) and, unless linkOnly, applies
 * the opportunity through the normal sync. The lead's opportunity also becomes the booking's own Insightly link.
 */
export async function applyRow(sb: SupabaseClient, row: CrossRow, linkOnly = false): Promise<string[]> {
  const id = Number(row.opportunity_id)
  if (!linkOnly && !updatesOn()) throw new Error('Insightly updates are switched off (INSIGHTLY_SYNC_UPDATES is not "on")')
  const { data: other } = await sb.from('travellers').select('id').eq('insightly_id', id).neq('id', row.traveller_id).limit(1)
  if (other?.length) throw new Error(`Opportunity ${id} is already on another traveller`)
  const { error } = await sb.from('travellers').update({ insightly_id: id }).eq('id', row.traveller_id)
  if (error) throw new Error(error.message)
  if (linkOnly) return ['link_only']
  // Kept fields: remember Insightly's value as already received, so the sync leaves the tracker's value alone.
  const { data: cc } = await sb.from('insightly_crosscheck').select('diffs').eq('traveller_id', row.traveller_id).maybeSingle()
  const keep = ((cc?.diffs ?? []) as Diff[]).filter(kept)
  const seen = (pre: boolean) => Object.fromEntries(keep.filter((d) => d.field.startsWith('traveller.') === pre)
    .map((d) => { const k = d.field.replace(/^traveller\./, ''); return [k, NUMERIC.includes(k) ? Number(d.insightly) : d.insightly] }))
  const tSeen = seen(true), bSeen = seen(false)
  if (Object.keys(tSeen).length) {
    const { data: t } = await sb.from('travellers').select('insightly_values').eq('id', row.traveller_id).single()
    await sb.from('travellers').update({ insightly_values: { ...(t?.insightly_values ?? {}), ...tSeen } }).eq('id', row.traveller_id)
  }
  if (row.booking_opp && Object.keys(bSeen).length) {
    const { data: b } = await sb.from('bookings').select('insightly_values').eq('id', row.booking_id).single()
    await sb.from('bookings').update({ insightly_values: { ...(b?.insightly_values ?? {}), ...bSeen } }).eq('id', row.booking_id)
  }
  if (row.booking_opp) {
    const { data: ob } = await sb.from('bookings').select('id').eq('insightly_id', id).neq('id', row.booking_id).limit(1)
    if (ob?.length) throw new Error(`Opportunity ${id} already has its own booking`)
    await sb.from('bookings').update({ insightly_id: id, insightly_url: `${crmUrl()}/details/Opportunity/${id}` }).eq('id', row.booking_id).is('insightly_id', null)
  }
  const r = await syncOpportunity(sb, id)
  if (r.status === 'skipped') throw new Error(r.reason)
  return 'fields' in r ? r.fields : []
}
