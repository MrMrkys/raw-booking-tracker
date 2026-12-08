import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeFirstWalk, crmUrl, fetchOpportunity, groupKey, legacyLinkAllowed, mapOpportunity, sameDestination, ownedFields, realChanges, startDateOf, updateChecks, type Fetched } from './insightly'

export type SyncResult =
  | { status: 'created'; booking: string }
  | { status: 'added_traveller'; booking: string; checks: string[] }
  | { status: 'updated' | 'unchanged' | 'would_update'; booking: string; fields: string[]; checks: string[] }
  | { status: 'skipped'; reason: string }
  | { status: 'dry-run'; booking: Record<string, unknown>; traveller: Record<string, unknown>; note: string }

/** Updates to existing bookings are applied only when INSIGHTLY_SYNC_UPDATES=on. Anything else (unset, "dry") logs the
 *  patch it would apply and changes nothing, so the first days can be reviewed in the audit log (spec 004 rollout). */
export const updatesOn = () => (process.env.INSIGHTLY_SYNC_UPDATES ?? '').trim().toLowerCase() === 'on'

const now = () => new Date()
/** Passengers of one group book within this time of each other. */
const GROUP_WINDOW_MS = 24 * 3600e3
const CLOSED = ['lost', 'abandoned', 'suspended']
const BOOKING_COLS = 'id,status,deposit_paid,route_id,vt_ref,trip_start_date,trip_end_date,insightly_values,created_at'
type Cur = { id: string; status: string; deposit_paid: string | null; route_id: string; vt_ref: string | null; trip_start_date: string | null; trip_end_date: string | null; insightly_values: Record<string, unknown> | null }
type Group = { id: string; route_id: string; trip_start_date: string | null; travellers: { first_name: string; surname: string }[] }
const GROUP_COLS = 'id,route_id,trip_start_date,travellers(id,first_name,surname)'

/** The booking another passenger already has: by parent opportunity, else by VT reference. Same destination and start
 *  date only, so a rebooking (also a parent link) never joins the old trip. */
async function relatedBooking(sb: SupabaseClient, id: number, f: Fetched['flat'], routes: Parameters<typeof sameDestination>[2]): Promise<Group | undefined> {
  const found: Group[] = []
  const parent = Number(f.Parent_Opportunity__c) || 0
  if (parent && parent !== id) {
    const { data: b } = await sb.from('bookings').select(GROUP_COLS).eq('insightly_id', parent).maybeSingle<Group>()
    if (b) found.push(b)
    else {
      const { data: t } = await sb.from('travellers').select('booking_id').eq('insightly_id', parent).maybeSingle<{ booking_id: string }>()
      const { data: tb } = t ? await sb.from('bookings').select(GROUP_COLS).eq('id', t.booking_id).maybeSingle<Group>() : { data: null }
      if (tb) found.push(tb)
    }
  }
  const vt = String(f.VT_reference__c ?? f.VT_reference___c ?? '').trim()
  if (!found.length && vt) {
    const { data: b } = await sb.from('bookings').select(GROUP_COLS).ilike('vt_ref', vt).not('insightly_id', 'is', null).maybeSingle<Group>()
    if (b) found.push(b)
  }
  return found.find((b) => sameDestination(f, b.route_id, routes) && !!b.trip_start_date && b.trip_start_date === startDateOf(f))
}
const oppLink = (id: number) => `${crmUrl()}/details/Opportunity/${id}`

/**
 * One opportunity, from the webhook or the sweep. The website makes one opportunity per passenger, so an opportunity is:
 * - a booking's own opportunity (bookings.insightly_id): booking fields, plus that passenger's traveller fields;
 * - another passenger's opportunity (travellers.insightly_id): only that traveller's fields;
 * - new, and from the same group as a recent booking: added to that booking as a traveller (owner, 28 Nov);
 * - new, and a legacy booking has its VT reference: linked to it;
 * - otherwise a new booking.
 */
export async function syncOpportunity(sb: SupabaseClient, id: number, opts: { dry?: boolean; fetched?: Fetched } = {}): Promise<SyncResult> {
  const [{ data: routes }, { data: users }, x] = await Promise.all([
    sb.from('routes').select('id,name,code_prefix,active,destination'),
    sb.from('app_users').select('id,email,role,active'),
    opts.fetched ? Promise.resolve(opts.fetched) : fetchOpportunity(id),
  ])
  // Only walks from 2027 are tracked (owner, 1 Dec 2026): earlier ones are ignored, new or already in the tracker.
  // A blank start date is not guessed: a new booking is skipped by createGate, an existing one is flagged by updateChecks.
  const early = beforeFirstWalk(startDateOf(x.flat))
  if (early) return { status: 'skipped', reason: early }
  const o = ownedFields(x, users ?? [])
  let { data: cur } = await sb.from('bookings').select(BOOKING_COLS).eq('insightly_id', id).maybeSingle<Cur>()

  // Another passenger's opportunity on an existing booking: only their traveller follows it.
  if (!cur) {
    const { data: t } = await sb.from('travellers').select('*').eq('insightly_id', id).maybeSingle()
    if (t) {
      const patch = { ...o.lead, status: o.booking.status }
      if (opts.dry || !updatesOn()) {
        const fields = realChanges(o.lead, t, t.insightly_values ?? {}).map((k) => `traveller.${k}`)
        return { status: fields.length ? 'would_update' : 'unchanged', booking: t.booking_id, fields, checks: [] }
      }
      const fields = await applyTraveller(sb, t.id, patch)
      const state = String(o.booking.status ?? '')
      if (fields.includes('status') && CLOSED.includes(state)) {
        await flag(sb, t.booking_id, [`Insightly set ${t.first_name} ${t.surname}'s own opportunity ${id} to ${state.toUpperCase()}${x.flat.STATE_REASON ? ` (${String(x.flat.STATE_REASON).trim()})` : ''}. Check whether they still travel`])
      }
      const real = fields.filter((f) => f !== 'status').map((f) => `traveller.${f}`)
      return { status: real.length ? 'updated' : 'unchanged', booking: t.booking_id, fields: real, checks: [] }
    }
  }

  // A booking from the old sheets has no Insightly number: link it by VT reference and flag it (owner, 28 Nov).
  let linked = false
  if (!cur) {
    const vt = String(x.flat.VT_reference__c ?? x.flat.VT_reference___c ?? '').trim()
    if (vt) {
      const { data: legacy } = await sb.from('bookings').select(BOOKING_COLS).ilike('vt_ref', vt).is('insightly_id', null).maybeSingle<Cur>()
      if (legacy && legacyLinkAllowed(x.flat, legacy.route_id, routes ?? [])) { cur = legacy; linked = true }
    }
  }

  if (!cur) {
    const m = mapOpportunity(x.flat, x.contact, x.ownerEmail, routes ?? [], users ?? [], now(), x.agency)
    if ('skip' in m) return { status: 'skipped', reason: m.skip }
    const key = groupKey(x.flat, String(m.traveller.surname ?? ''))

    // Another passenger of a group that already has a booking: add them as a traveller.
    let g: Group | undefined
    if (key) {
      const since = new Date(Date.parse(String(x.flat.DATE_CREATED_UTC ?? now().toISOString())) - GROUP_WINDOW_MS).toISOString()
      const { data: group } = await sb.from('bookings').select(GROUP_COLS).eq('insightly_group', key).gte('created_at', since).order('created_at').limit(1)
      g = group?.[0] as Group | undefined
    }
    // No [group] in the name: the parent opportunity, or the same VT reference, names the booking (8 Dec 2026 backfill).
    g ??= await relatedBooking(sb, id, x.flat, routes ?? [])
    if (g) {
      if (opts.dry) return { status: 'dry-run', booking: { join: g.id }, traveller: m.traveller, note: 'joins an existing booking' }
      const checks = [`Insightly opportunity ${id} is another passenger of this booking (${oppLink(id)}); added as a traveller. Choose the lead passenger on the Travellers tab`]
      const same = g.travellers.some((t) => t.first_name.toLowerCase() === String(m.traveller.first_name).toLowerCase() && t.surname.toLowerCase() === String(m.traveller.surname).toLowerCase())
      if (same) checks.push(`the new traveller has the same name as another traveller (${m.traveller.first_name} ${m.traveller.surname}); the website may have saved the booker's name. Check the name in Insightly`)
      const { data: row, error } = await sb.from('travellers')
        .insert({ ...m.traveller, is_lead: false, position: g.travellers.length, booking_id: g.id, insightly_id: id }).select('id').single()
      if (error) {
        if (error.code === '23505') return { status: 'skipped', reason: 'duplicate' }
        throw new Error(error.message)
      }
      await applyTraveller(sb, row.id, { ...o.lead, status: o.booking.status })
      await flag(sb, g.id, checks)
      return { status: 'added_traveller', booking: g.id, checks }
    }

    if (opts.dry) return { status: 'dry-run', booking: m.booking, traveller: m.traveller, note: m.note }
    const { data: row, error } = await sb.from('bookings').insert({ ...m.booking, insightly_group: key }).select('id').single()
    if (error) {
      if (error.code === '23505') return { status: 'skipped', reason: 'duplicate' }
      throw new Error(error.message)
    }
    const { data: trav } = await sb.from('travellers').insert({ ...m.traveller, booking_id: row.id, insightly_id: id }).select('id').single()
    await sb.from('notes').insert({ booking_id: row.id, category: 'general', body: m.note })
    // Records what Insightly sent, so later admin edits are kept until Insightly changes the field (FR-009a).
    await sb.rpc('apply_insightly_update', { p_booking: row.id, p_patch: o.booking, p_lead: {} })
    if (trav) await applyTraveller(sb, trav.id, o.lead)
    return { status: 'created', booking: row.id }
  }

  let vtTaken = false
  if (o.booking.vt_ref && String(o.booking.vt_ref).toLowerCase() !== String(cur.vt_ref ?? '').toLowerCase()) {
    const { data: other } = await sb.from('bookings').select('id').ilike('vt_ref', String(o.booking.vt_ref)).neq('id', cur.id).limit(1)
    vtTaken = !!other?.length
  }
  const u = updateChecks(x.flat, o, cur, routes ?? [], vtTaken)
  const state = String(o.booking.status ?? '')
  const closing = CLOSED.includes(state) && cur.status !== state

  if (opts.dry || !updatesOn()) {
    // List only what would really change, so the dry-run log can be trusted before updates are switched on.
    const { data: full } = await sb.from('bookings').select('*').eq('id', cur.id).single()
    const { data: own } = await sb.from('travellers').select('*').eq('booking_id', cur.id).or(`insightly_id.eq.${id},and(is_lead.eq.true,insightly_id.is.null)`).limit(1)
    const t = own?.[0]
    const fields = [
      ...realChanges(u.booking, full ?? {}, full?.insightly_values ?? {}),
      ...(t ? realChanges(o.lead, t, t.insightly_values ?? {}).map((k) => `traveller.${k}`) : []),
    ]
    return { status: fields.length ? 'would_update' : 'unchanged', booking: cur.id, fields, checks: u.checks }
  }
  if (linked) {
    await sb.from('bookings').update({ insightly_id: id, insightly_url: oppLink(id) }).eq('id', cur.id)
    u.checks.unshift(`linked to Insightly opportunity ${id} by VT reference`)
  }
  const { data: changed, error } = await sb.rpc('apply_insightly_update', { p_booking: cur.id, p_patch: u.booking, p_lead: {} })
  if (error) throw new Error(error.message)
  // The passenger on this opportunity: the traveller who carries its number, or (older bookings) the lead.
  const { data: own } = await sb.from('travellers').select('id').eq('booking_id', cur.id).eq('insightly_id', id).maybeSingle()
  let travellerId = own?.id as string | undefined
  if (!travellerId) {
    const { data: lead } = await sb.from('travellers').select('id,insightly_id').eq('booking_id', cur.id).eq('is_lead', true).maybeSingle()
    if (lead && !lead.insightly_id) {
      travellerId = lead.id
      await sb.from('travellers').update({ insightly_id: id }).eq('id', lead.id)
    }
  }
  const tFields = travellerId ? await applyTraveller(sb, travellerId, o.lead) : []
  const fields = [...((changed as string[] | null) ?? []), ...tFields.map((f) => `traveller.${f}`)]
  const notes: string[] = []
  if (closing && fields.includes('status')) {
    const reason = String(x.flat.STATE_REASON ?? '').trim()
    notes.push(`Insightly set this booking to ${state.toUpperCase()}${reason ? `. Reason in Insightly: ${reason}` : ''}.`)
  }
  // Only flag what is new: a check that was already raised and still holds would otherwise be repeated on every save.
  const fresh = fields.length || linked ? u.checks : []
  if (fresh.length) notes.push(flagNote(fresh))
  if (fresh.length) await sb.from('bookings').update({ needs_review: true }).eq('id', cur.id)
  for (const body of notes) await sb.from('notes').insert({ booking_id: cur.id, category: 'general', body })
  return { status: fields.length ? 'updated' : 'unchanged', booking: cur.id, fields, checks: u.checks }
}

async function applyTraveller(sb: SupabaseClient, traveller: string, patch: Record<string, unknown>): Promise<string[]> {
  if (!Object.keys(patch).length) return []
  const { data, error } = await sb.rpc('apply_insightly_traveller', { p_traveller: traveller, p_patch: patch })
  if (error) throw new Error(error.message)
  return (data as string[] | null) ?? []
}

export const flagNote = (checks: string[]) => `From Insightly, please check: ${checks.join('; ')}.`

/** Marks the booking for review and adds the checks as one note. */
export async function flag(sb: SupabaseClient, booking: string, checks: string[]) {
  await sb.from('bookings').update({ needs_review: true }).eq('id', booking)
  await sb.from('notes').insert({ booking_id: booking, category: 'general', body: flagNote(checks) })
}

/** What goes into the audit log for one result: never client data, only ids, field names and reasons. */
export function auditDetail(r: SyncResult): { result: string } & Record<string, unknown> {
  switch (r.status) {
    case 'created': return { result: 'created', booking: r.booking }
    case 'added_traveller': return { result: 'added_traveller', booking: r.booking }
    case 'skipped': return { result: 'skipped', reason: r.reason }
    case 'dry-run': return { result: 'dry_run' }
    default: return { result: r.status, booking: r.booking, fields: r.fields, checks: r.checks.length }
  }
}
