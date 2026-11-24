'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isoDate, str } from '@/lib/issues'
import { requirePerm } from '@/lib/session'

const go = (kind: 'error' | 'saved', msg: string, extra = ''): never => redirect(`/complaints?${extra}${kind}=${encodeURIComponent(msg)}`)

function parse(fd: FormData) {
  const channel = str(fd, 'channel'), contact = isoDate(str(fd, 'contact_date')), resolvedRaw = str(fd, 'resolved_date')
  const resolved = resolvedRaw ? isoDate(resolvedRaw) : null
  if (!['phone', 'email', 'in_person'].includes(channel)) return { error: 'Choose how the client made contact' }
  if (!contact) return { error: 'Enter the contact date' }
  if (resolvedRaw && !resolved) return { error: 'Resolved date is not a valid date' }
  if (resolved && resolved < contact) return { error: 'Resolved date cannot be before the contact date' }
  const summary = str(fd, 'summary').slice(0, 4000)
  if (!summary) return { error: 'Write a short issue summary' }
  if (!str(fd, 'handled_by')) return { error: 'Choose who handled it' }
  return { data: { channel, contact_date: contact, resolved_date: resolved, summary, handled_by: str(fd, 'handled_by'), client_name: str(fd, 'client_name') } }
}

export async function createComplaint(fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const p = parse(fd)
  if ('error' in p) return go('error', p.error!, 'new=1&')
  const bookingId = str(fd, 'booking_id')
  if (!bookingId) return go('error', 'Choose the booking this issue belongs to', 'new=1&')
  const { data: b } = await sb.from('bookings').select('id,travellers(first_name,surname,is_lead)').eq('id', bookingId).maybeSingle()
  if (!b) return go('error', 'That booking was not found', 'new=1&')
  const lead = (b.travellers as { first_name: string; surname: string; is_lead: boolean }[]).find((t) => t.is_lead) ?? (b.travellers as { first_name: string; surname: string }[])[0]
  const client = p.data!.client_name || (lead ? `${lead.first_name} ${lead.surname}` : '')
  if (!client) return go('error', 'Enter the client name', 'new=1&')
  const { error } = await sb.from('complaints').insert({ ...p.data!, client_name: client, booking_id: b.id, created_by: me.id, updated_by: me.id })
  if (error) return go('error', error.message, 'new=1&')
  revalidatePath('/complaints'); revalidatePath(`/bookings/${b.id}`)
  return go('saved', 'Issue logged')
}

export async function updateComplaint(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const p = parse(fd)
  if ('error' in p) return go('error', p.error!)
  if (!p.data!.client_name) return go('error', 'Enter the client name')
  const { error } = await sb.from('complaints').update({ ...p.data!, updated_by: me.id }).eq('id', id)
  if (error) return go('error', error.message)
  revalidatePath('/complaints')
  return go('saved', 'Issue updated')
}
