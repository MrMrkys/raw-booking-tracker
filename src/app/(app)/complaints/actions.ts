'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { destinationName, isDestination } from '@/lib/destination'
import { HANDLERS, isoDate, manilaToday, str } from '@/lib/issues'
import { pageUrl } from '@/lib/return-to'
import { requirePerm } from '@/lib/session'

const go = async (kind: 'error' | 'saved', msg: string, extra = ''): Promise<never> => redirect(`${await pageUrl('/complaints')}${extra}${kind}=${encodeURIComponent(msg)}`)

function parse(fd: FormData) {
  const channel = str(fd, 'channel'), contact = isoDate(str(fd, 'contact_date')), resolvedRaw = str(fd, 'resolved_date')
  const resolved = resolvedRaw ? isoDate(resolvedRaw) : null
  if (!['phone', 'email', 'in_person'].includes(channel)) return { error: 'Choose how the client made contact' }
  if (!contact) return { error: 'Enter the contact date' }
  if (resolvedRaw && !resolved) return { error: 'Resolved date is not a valid date' }
  if (resolved && resolved < contact) return { error: 'Resolved date cannot be before the contact date' }
  const summary = str(fd, 'summary').slice(0, 4000)
  if (!summary) return { error: 'Write a short issue summary' }
  if (!(HANDLERS as readonly string[]).includes(str(fd, 'handled_by'))) return { error: 'Choose who handled it' }
  return { data: { channel, contact_date: contact, resolved_date: resolved, summary, handled_by: str(fd, 'handled_by'), client_name: str(fd, 'client_name') } }
}

export async function createComplaint(fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const p = parse(fd)
  if ('error' in p) return go('error', p.error!, 'new=1&')
  const ref = str(fd, 'vt_ref')
  const sel = 'id,destination,travellers(first_name,surname,is_lead)'
  type Hit = { id: string; destination: string; travellers: { first_name: string; surname: string; is_lead: boolean }[] }
  let b: Hit | null = null
  if (ref) {
    if (!/^[\w\-./ ]{1,40}$/.test(ref)) return go('error', 'That VT reference has characters a VT reference does not use', 'new=1&')
    const exact = ref.replace(/[\\%_]/g, '\\$&')
    b = ((await sb.from('bookings').select(sel).ilike('vt_ref', exact).limit(1)).data?.[0] as Hit | undefined) ?? null
    if (!b) b = ((await sb.from('bookings').select(sel).contains('extra_vt_refs', [ref]).limit(1)).data?.[0] as Hit | undefined) ?? null
    if (!b) return go('error', `No booking has the VT reference ${ref}. Check it and try again.`, 'new=1&')
  } else if (str(fd, 'booking_id')) {
    b = ((await sb.from('bookings').select(sel).eq('id', str(fd, 'booking_id')).maybeSingle()).data as Hit | null)
    if (!b) return go('error', 'That booking was not found', 'new=1&')
  } else return go('error', 'Enter the VT reference of the booking', 'new=1&')
  const lead = b.travellers.find((t) => t.is_lead) ?? b.travellers[0]
  const client = p.data!.client_name || (lead ? `${lead.first_name} ${lead.surname}` : '')
  if (!client) return go('error', 'Enter the client name', 'new=1&')
  const { error } = await sb.from('complaints').insert({ ...p.data!, client_name: client, booking_id: b.id, created_by: me.id, updated_by: me.id })
  if (error) return go('error', error.message, 'new=1&')
  revalidatePath('/complaints'); revalidatePath(`/bookings/${b.id}`)
  const d = isDestination(b.destination) ? destinationName(b.destination) : b.destination
  return go('saved', `Issue logged under ${d}`)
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

export async function deleteComplaint(id: string) {
  const { sb } = await requirePerm('bookings.write')
  const { data, error } = await sb.from('complaints').delete().eq('id', id).select('id, booking_id')
  if (error) return go('error', error.message)
  if (!data?.length) return go('error', 'That issue was already removed')
  revalidatePath('/complaints'); revalidatePath(`/bookings/${data[0].booking_id}`)
  return go('saved', 'Issue deleted (recorded in the audit log)')
}

/** One-click resolve (today, Manila time) or reopen. */
export async function setResolved(id: string, resolve: boolean) {
  const { sb, me } = await requirePerm('bookings.write')
  const { data: row } = await sb.from('complaints').select('contact_date').eq('id', id).maybeSingle()
  if (!row) return go('error', 'That issue was not found')
  const today = manilaToday()
  const date = resolve ? (today < row.contact_date ? row.contact_date : today) : null
  const { error } = await sb.from('complaints').update({ resolved_date: date, updated_by: me.id }).eq('id', id)
  if (error) return go('error', error.message)
  revalidatePath('/complaints')
  return go('saved', resolve ? 'Issue marked resolved' : 'Issue reopened')
}
