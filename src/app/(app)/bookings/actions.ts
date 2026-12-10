'use server'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { validateDates } from '@/lib/dates'
import { destinationLabel } from '@/lib/destination'
import { CHECKLIST, statusesFor, STATUS_LABEL, STATUS_NEEDS_REASON, type BookingStatus } from '@/lib/domain'
import { isoDate, str } from '@/lib/issues'
import { bookingKeys, bookingSchema, noteSchema, readForm, travellerSchema } from '@/lib/schemas'
import { requirePerm } from '@/lib/session'
import type { FormResult } from '@/components/ActionForm'

/** Returns to the booking, staying on the tab the person was using (the tab is in the page address). */
async function back(id: string, kind: 'error' | 'saved', msg: string): Promise<never> {
  // A redirect alone leaves pages reused for 30 s (next.config.ts staleTimes) showing the old data; this clears them.
  if (kind === 'saved') revalidatePath('/bookings')
  let tab = '', ret = ''
  try { const q = new URL((await headers()).get('referer') ?? '').searchParams; tab = q.get('tab') ?? ''; ret = q.get('ret') ?? '' } catch {}
  redirect(`/bookings/${id}?${/^[a-z]+$/.test(tab) ? `tab=${tab}&` : ''}${/^\/bookings(\?[^\s#]*)?$/.test(ret) ? `ret=${encodeURIComponent(ret)}&` : ''}${kind}=${encodeURIComponent(msg)}`)
}
/** FR-009: fields Insightly sent are read-only for everyone but admins. Their values are dropped from a non-admin save. */
async function insightlyKeys(sb: Awaited<ReturnType<typeof requirePerm>>['sb'], table: 'bookings' | 'travellers', id: string) {
  const { data: row } = await sb.from(table).select('insightly_values').eq('id', id).maybeSingle()
  return new Set(Object.keys((row?.insightly_values as Record<string, unknown> | undefined) ?? {}))
}
async function dropInsightlyFields(sb: Awaited<ReturnType<typeof requirePerm>>['sb'], table: 'bookings' | 'travellers', id: string, data: Record<string, unknown>) {
  for (const k of await insightlyKeys(sb, table, id)) delete data[k]
}
const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Check the form'
const firstField = (e: { issues: { path: PropertyKey[] }[] }) => { const k = e.issues[0]?.path[0]; return typeof k === 'string' ? k : undefined }

function parseBooking(fd: FormData) {
  const r = bookingSchema.safeParse(readForm(fd, bookingKeys))
  return r.success ? { data: r.data as Record<string, unknown> } : { error: firstIssue(r.error), field: firstField(r.error) }
}
const DUPLICATE_VT = 'That VT reference is already on another booking.'
/** Database errors in plain words. Anything unexpected gets a general message rather than the raw database text. */
const saveFailed = (e: { code?: string; message: string }): FormResult =>
  e.code === '23505' ? { error: DUPLICATE_VT, field: 'vt_ref' } : { error: 'The booking could not be saved. Try again, and if it keeps happening tell an administrator.' }

/** FR-022: impossible date combinations are refused, unless an admin gives a reason (kept as a note).
 *  `locked`: Insightly fields this person cannot change; a rule between two of them is not theirs to fix. */
async function dateRules(data: Record<string, unknown>, fd: FormData, perms: Set<string>, locked = new Set<string>()) {
  const errors = validateDates(data as Record<string, string | null>, (a, z) => locked.has(a) && locked.has(z))
  if (!errors.length) return { ok: true as const, note: null }
  const reason = String(fd.get('override_reason') ?? '').trim()
  if (perms.has('admin.override_dates') && reason) return { ok: true as const, note: `Date rule overridden (${errors.join('; ')}). Reason: ${reason}` }
  return { ok: false as const, message: errors.join('. ') + (perms.has('admin.override_dates') ? '. As an admin, save again and give a reason when asked.' : '.') }
}

/** Saves a new booking. On a problem it returns the message (and the field) so the form keeps everything typed. */
export async function createBooking(fd: FormData): Promise<FormResult> {
  const { sb, me, perms } = await requirePerm('bookings.write')
  const p = parseBooking(fd)
  if ('error' in p) return { error: p.error!, field: p.field }
  const data = p.data!
  const people: (typeof travellerSchema._output)[] = []
  const leadKey = String(fd.get('lead') ?? '')
  let leadAt = 0
  for (let n = 0; n < 60; n++) {
    if (!fd.has(`t_${n}_first_name`)) continue
    const t = travellerSchema.safeParse({
      first_name: fd.get(`t_${n}_first_name`), surname: fd.get(`t_${n}_surname`), room_type: fd.get(`t_${n}_room_type`),
      dietary_medical: fd.get(`t_${n}_dietary_medical`), bike_height: fd.get(`t_${n}_bike_height`),
    })
    if (!t.success) return { error: `Traveller ${people.length + 1}: ${firstIssue(t.error)}`, field: `t_${n}_${firstField(t.error) ?? 'first_name'}` }
    if (String(n) === leadKey) leadAt = people.length
    people.push(t.data)
  }
  if (!people.length) return { error: 'Add at least one traveller', tab: 'travellers' }
  const rule = await dateRules(data, fd, perms)
  if (!rule.ok) return { error: rule.message, tab: 'booking' }

  const { data: row, error } = await sb.from('bookings').insert({ ...data, created_by: me.id, updated_by: me.id }).select('id').single()
  if (error) return saveFailed(error)
  await sb.from('travellers').insert(people.map((t, i) => ({ ...t, booking_id: row.id, is_lead: i === leadAt, position: i })))
  const opening = String(fd.get('first_note') ?? '').trim()
  if (opening) await sb.from('notes').insert({ booking_id: row.id, category: 'general', body: opening.slice(0, 5000), author_id: me.id })
  if (rule.note) await sb.from('notes').insert({ booking_id: row.id, category: 'general', body: rule.note, author_id: me.id })
  revalidatePath('/bookings')
  redirect(`/bookings/${row.id}?saved=Booking created`)
}

/** Saves the Booking details and Special requests tabs. Problems come back to the form, which keeps the edits. */
export async function updateBooking(id: string, fd: FormData): Promise<FormResult> {
  const { sb, me, perms } = await requirePerm('bookings.write')
  const p = parseBooking(fd)
  if ('error' in p) return { error: p.error!, field: p.field }
  const locked = me.role !== 'admin' ? await insightlyKeys(sb, 'bookings', id) : new Set<string>()
  const rule = await dateRules(p.data!, fd, perms, locked)
  if (!rule.ok) return { error: rule.message, tab: 'booking' }
  for (const k of locked) delete p.data![k]
  const { data: rows, error } = await sb.from('bookings').update({ ...p.data!, updated_by: me.id })
    .eq('id', id).eq('updated_at', String(fd.get('expected'))).select('id')
  if (error) return saveFailed(error)
  if (!rows?.length) return { error: 'Someone else changed this booking while you were editing, so your changes were not saved. Copy anything you need, reload the page to see their changes, then try again.' }
  if (rule.note) await sb.from('notes').insert({ booking_id: id, category: 'general', body: rule.note, author_id: me.id })
  revalidatePath('/bookings')
  return back(id, 'saved', 'Saved')
}

/** FR-014: statuses follow Insightly. WON needs a deposit date; LOST, Abandoned and Suspended need a reason (kept as a note). */
export async function setStatus(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const status = String(fd.get('status')) as BookingStatus
  if (!(status in STATUS_LABEL)) return back(id, 'error', 'Unknown status')
  if (me.role !== 'admin') {
    const { data: cur } = await sb.from('bookings').select('insightly_values').eq('id', id).maybeSingle()
    if (cur?.insightly_values && 'status' in cur.insightly_values) return back(id, 'error', 'The status follows Insightly. Change it in Insightly, or ask an admin')
  }
  const reason = String(fd.get('reason') ?? '').trim()
  if (STATUS_NEEDS_REASON.includes(status) && !reason) return back(id, 'error', `Say why the booking is ${STATUS_LABEL[status]}`)
  if (status === 'won') {
    const { data: b } = await sb.from('bookings').select('deposit_paid').eq('id', id).maybeSingle()
    if (!b?.deposit_paid) return back(id, 'error', 'WON is used only once the deposit is paid. Enter the deposit date on the Booking details tab first.')
  }
  const { error } = await sb.from('bookings').update({ status, updated_by: me.id }).eq('id', id)
  if (error) return back(id, 'error', error.message)
  if (reason) await sb.from('notes').insert({ booking_id: id, category: 'general', body: `Status set to ${STATUS_LABEL[status]}. ${reason}`, author_id: me.id })
  revalidatePath('/bookings')
  return back(id, 'saved', `Status: ${STATUS_LABEL[status]}`)
}

export async function deleteBooking(id: string, fd: FormData) {
  const { sb } = await requirePerm('admin.delete')
  if (String(fd.get('confirm_text') ?? '').trim() !== 'DELETE') return back(id, 'error', 'Deleting was not confirmed. Type DELETE to confirm.')
  const { data: before } = await sb.from('bookings').select('vt_ref,trip_code,trip_start_date').eq('id', id).maybeSingle()
  await sb.rpc('log_event', { p_type: 'booking_delete', p_detail: { booking: id, ...before } })
  const { error } = await sb.from('bookings').delete().eq('id', id)
  if (error) return back(id, 'error', error.message)
  revalidatePath('/bookings')
  redirect('/bookings')
}

export async function setChecklist(id: string, item: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const c = CHECKLIST.find((x) => x.key === item)
  if (!c) return back(id, 'error', 'Unknown checklist item')
  const status = String(fd.get('status'))
  if (!(status in statusesFor(c.kind))) return back(id, 'error', 'Unknown status')
  const note = String(fd.get('note') ?? '').trim() || null
  const { error } = await sb.from('checklist_items').upsert({ booking_id: id, item, status, note, updated_by: me.id, updated_at: new Date().toISOString() })
  if (error) return back(id, 'error', error.message)
  return back(id, 'saved', 'Checklist updated')
}

export async function addTraveller(id: string, fd: FormData) {
  const { sb } = await requirePerm('bookings.write')
  const t = travellerSchema.safeParse(Object.fromEntries(fd))
  if (!t.success) return back(id, 'error', firstIssue(t.error))
  const { count } = await sb.from('travellers').select('id', { count: 'exact', head: true }).eq('booking_id', id)
  const { error } = await sb.from('travellers').insert({ ...t.data, booking_id: id, is_lead: !count, position: count ?? 0 })
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Traveller added')
}

export async function updateTraveller(id: string, tid: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const t = travellerSchema.safeParse(Object.fromEntries(fd))
  if (!t.success) return back(id, 'error', firstIssue(t.error))
  const data: Record<string, unknown> = { ...t.data }
  if (me.role !== 'admin') await dropInsightlyFields(sb, 'travellers', tid, data)
  if (!Object.keys(data).length) return back(id, 'saved', 'Nothing to save')
  const { error } = await sb.from('travellers').update(data).eq('id', tid).eq('booking_id', id)
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Traveller saved')
}

/** Exactly one lead passenger: moving the lead clears the previous one. */
export async function setLead(id: string, tid: string) {
  const { sb } = await requirePerm('bookings.write')
  const a = await sb.from('travellers').update({ is_lead: false }).eq('booking_id', id).neq('id', tid)
  if (a.error) return back(id, 'error', a.error.message)
  const b = await sb.from('travellers').update({ is_lead: true }).eq('id', tid).eq('booking_id', id)
  return b.error ? back(id, 'error', b.error.message) : back(id, 'saved', 'Lead passenger changed')
}

export async function removeTraveller(id: string, tid: string) {
  const { sb } = await requirePerm('bookings.write')
  const { count } = await sb.from('travellers').select('id', { count: 'exact', head: true }).eq('booking_id', id)
  if ((count ?? 0) <= 1) return back(id, 'error', 'A booking needs at least one traveller')
  const { data: gone } = await sb.from('travellers').select('is_lead').eq('id', tid).eq('booking_id', id).maybeSingle()
  const { error } = await sb.from('travellers').delete().eq('id', tid).eq('booking_id', id)
  if (error) return back(id, 'error', error.message)
  if (gone?.is_lead) { // the lead was removed: the next traveller becomes lead
    const { data: next } = await sb.from('travellers').select('id').eq('booking_id', id).order('position').limit(1)
    if (next?.[0]) await sb.from('travellers').update({ is_lead: true }).eq('id', next[0].id)
  }
  return back(id, 'saved', 'Traveller removed')
}

export async function addNote(id: string, fd: FormData): Promise<FormResult> {
  const { sb, me } = await requirePerm('bookings.write')
  const n = noteSchema.safeParse(Object.fromEntries(fd))
  if (!n.success) return { error: firstIssue(n.error), field: 'body' }
  const people = [...new Set(fd.getAll('tag').map(String))]
  if (!people.length) {
    const { error } = await sb.from('notes').insert({ ...n.data, booking_id: id, author_id: me.id })
    return error ? { error: error.message } : back(id, 'saved', 'Note added')
  }
  const due = isoDate(str(fd, 'due_date'))
  if (!due) return { error: 'Enter a due date for the people you ticked', field: 'due_date' }
  const { data: who } = await sb.from('app_users').select('display_name').in('id', people).order('display_name')
  const { data: dest, error } = await sb.rpc('add_tagged_note', { p_booking: id, p_category: n.data.category, p_body: n.data.body, p_people: people, p_due: due })
  if (error) return { error: error.message }
  revalidatePath('/tasks')
  return back(id, 'saved', `Note added. Task created in ${destinationLabel(dest)} for ${(who ?? []).map((u) => u.display_name).join(', ')}`)
}

/** Ops log and CS contact log share one table (FR-051, FR-061). */
export async function addLog(id: string, kind: 'ops' | 'cs', fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const body = String(fd.get('body') ?? '').trim()
  const entry_date = String(fd.get('entry_date') ?? '')
  if (!body) return back(id, 'error', 'Write something first')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry_date)) return back(id, 'error', 'Choose a date')
  const type = kind === 'cs' ? String(fd.get('type') || 'other') : null
  const { error } = await sb.from('log_entries').insert({ booking_id: id, kind, entry_date, type, body, author_id: me.id })
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Log entry added')
}

export async function addAddon(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const name = String(fd.get('name') ?? '').trim()
  if (!name) return back(id, 'error', 'Name the add-on')
  // FR-064: when admins keep an add-on list, only names from it are accepted.
  const { data: opts } = await sb.from('addon_options').select('name').eq('active', true)
  if (opts?.length && !opts.some((o) => o.name.toLowerCase() === name.toLowerCase())) return back(id, 'error', 'Choose an add-on from the list. Admins can add names in Admin > Settings.')
  const { error } = await sb.from('addons').insert({ booking_id: id, name, requested_by: me.id })
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Add-on requested')
}

export async function confirmAddon(id: string, addonId: string) {
  const { sb, me } = await requirePerm('bookings.write')
  const { error } = await sb.from('addons').update({ state: 'confirmed', confirmed_on: new Date().toISOString().slice(0, 10), confirmed_by: me.id }).eq('id', addonId).eq('booking_id', id)
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Add-on confirmed')
}

export async function markReviewed(id: string) {
  const { sb, me } = await requirePerm('bookings.write')
  const { error } = await sb.from('bookings').update({ needs_review: false, updated_by: me.id }).eq('id', id)
  if (error) return back(id, 'error', error.message)
  revalidatePath('/bookings')
  return back(id, 'saved', 'Marked as reviewed')
}
