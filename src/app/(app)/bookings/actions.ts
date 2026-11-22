'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { validateDates } from '@/lib/dates'
import { CHECKLIST } from '@/lib/domain'
import { bookingKeys, bookingSchema, noteSchema, readForm, travellerSchema } from '@/lib/schemas'
import { requirePerm } from '@/lib/session'

const back = (id: string, kind: 'error' | 'saved', msg: string): never =>
  redirect(`/bookings/${id}?${kind}=${encodeURIComponent(msg)}`)
const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Check the form'

function parseBooking(fd: FormData) {
  const r = bookingSchema.safeParse(readForm(fd, bookingKeys))
  return r.success ? { data: r.data as Record<string, unknown> } : { error: firstIssue(r.error) }
}

/** FR-022: impossible date combinations are refused, unless an admin gives a reason (kept as a note). */
async function dateRules(data: Record<string, unknown>, fd: FormData, perms: Set<string>) {
  const errors = validateDates(data as Record<string, string | null>)
  if (!errors.length) return { ok: true as const, note: null }
  const reason = String(fd.get('override_reason') ?? '').trim()
  if (perms.has('admin.override_dates') && reason) return { ok: true as const, note: `Date rule overridden (${errors.join('; ')}). Reason: ${reason}` }
  return { ok: false as const, message: errors.join('. ') + (perms.has('admin.override_dates') ? '. As an admin you can enter a reason to override.' : '.') }
}

export async function createBooking(fd: FormData) {
  const { sb, me, perms } = await requirePerm('bookings.write')
  const p = parseBooking(fd)
  if ('error' in p) redirect(`/bookings/new?error=${encodeURIComponent(p.error!)}`)
  const data = p.data!
  const first = travellerSchema.safeParse({
    first_name: fd.get('first_name'), surname: fd.get('surname'), room_type: fd.get('room_type'), dietary_medical: fd.get('dietary_medical'), bike_height: fd.get('bike_height'),
  })
  if (!first.success) redirect(`/bookings/new?error=${encodeURIComponent(firstIssue(first.error))}`)
  const rule = await dateRules(data, fd, perms)
  if (!rule.ok) redirect(`/bookings/new?error=${encodeURIComponent(rule.message)}`)

  const { data: row, error } = await sb.from('bookings').insert({ ...data, created_by: me.id, updated_by: me.id }).select('id').single()
  if (error) {
    const dupe = error.code === '23505' ? 'That VT reference is already on another booking.' : error.message
    redirect(`/bookings/new?error=${encodeURIComponent(dupe)}`)
  }
  await sb.from('travellers').insert({ ...first.data, booking_id: row.id, is_lead: true, position: 0 })
  if (rule.note) await sb.from('notes').insert({ booking_id: row.id, category: 'general', body: rule.note, author_id: me.id })
  revalidatePath('/bookings')
  redirect(`/bookings/${row.id}?saved=Booking created`)
}

export async function updateBooking(id: string, fd: FormData) {
  const { sb, me, perms } = await requirePerm('bookings.write')
  const p = parseBooking(fd)
  if ('error' in p) return back(id, 'error', p.error!)
  const rule = await dateRules(p.data!, fd, perms)
  if (!rule.ok) return back(id, 'error', rule.message)
  const { data: rows, error } = await sb.from('bookings').update({ ...p.data!, updated_by: me.id })
    .eq('id', id).eq('updated_at', String(fd.get('expected'))).select('id')
  if (error) return back(id, 'error', error.code === '23505' ? 'That VT reference is already on another booking.' : error.message)
  if (!rows?.length) return back(id, 'error', 'Someone else changed this booking while you were editing. Your changes were not saved. Review the current values and try again.')
  if (rule.note) await sb.from('notes').insert({ booking_id: id, category: 'general', body: rule.note, author_id: me.id })
  revalidatePath('/bookings')
  return back(id, 'saved', 'Saved')
}

export async function setStatus(id: string, status: 'active' | 'cancelled' | 'completed', fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const reason = String(fd.get('reason') ?? '').trim()
  if (status === 'cancelled' && !reason) return back(id, 'error', 'Say why the booking is cancelled')
  const { error } = await sb.from('bookings').update({ status, updated_by: me.id }).eq('id', id)
  if (error) return back(id, 'error', error.message)
  if (reason) await sb.from('notes').insert({ booking_id: id, category: 'general', body: `Status set to ${status}. ${reason}`, author_id: me.id })
  revalidatePath('/bookings')
  return back(id, 'saved', `Status: ${status}`)
}

export async function deleteBooking(id: string) {
  const { sb } = await requirePerm('admin.delete')
  const { error } = await sb.from('bookings').delete().eq('id', id)
  if (error) return back(id, 'error', error.message)
  revalidatePath('/bookings')
  redirect('/bookings')
}

export async function setChecklist(id: string, item: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  if (!CHECKLIST.some((c) => c.key === item)) return back(id, 'error', 'Unknown checklist item')
  const status = String(fd.get('status'))
  if (!['not_done', 'done', 'not_applicable'].includes(status)) return back(id, 'error', 'Unknown status')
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
  const { sb } = await requirePerm('bookings.write')
  const t = travellerSchema.safeParse(Object.fromEntries(fd))
  if (!t.success) return back(id, 'error', firstIssue(t.error))
  const { error } = await sb.from('travellers').update(t.data).eq('id', tid).eq('booking_id', id)
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Traveller saved')
}

export async function removeTraveller(id: string, tid: string) {
  const { sb } = await requirePerm('bookings.write')
  const { count } = await sb.from('travellers').select('id', { count: 'exact', head: true }).eq('booking_id', id)
  if ((count ?? 0) <= 1) return back(id, 'error', 'A booking needs at least one traveller')
  const { error } = await sb.from('travellers').delete().eq('id', tid).eq('booking_id', id)
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Traveller removed')
}

export async function addNote(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const n = noteSchema.safeParse(Object.fromEntries(fd))
  if (!n.success) return back(id, 'error', firstIssue(n.error))
  const { error } = await sb.from('notes').insert({ ...n.data, booking_id: id, author_id: me.id })
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Note added')
}

/** Ops log and Manila contact log share one table (FR-051, FR-061). */
export async function addLog(id: string, kind: 'ops' | 'manila', fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const body = String(fd.get('body') ?? '').trim()
  const entry_date = String(fd.get('entry_date') ?? '')
  if (!body) return back(id, 'error', 'Write something first')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry_date)) return back(id, 'error', 'Choose a date')
  const type = kind === 'manila' ? String(fd.get('type') || 'other') : null
  const { error } = await sb.from('log_entries').insert({ booking_id: id, kind, entry_date, type, body, author_id: me.id })
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Log entry added')
}

export async function addAddon(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const name = String(fd.get('name') ?? '').trim()
  if (!name) return back(id, 'error', 'Name the add-on')
  const { error } = await sb.from('addons').insert({ booking_id: id, name, requested_by: me.id })
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Add-on requested')
}

export async function confirmAddon(id: string, addonId: string) {
  const { sb, me } = await requirePerm('bookings.write')
  const { error } = await sb.from('addons').update({ state: 'confirmed', confirmed_on: new Date().toISOString().slice(0, 10), confirmed_by: me.id }).eq('id', addonId).eq('booking_id', id)
  return error ? back(id, 'error', error.message) : back(id, 'saved', 'Add-on confirmed')
}
