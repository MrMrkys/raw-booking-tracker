'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isReassignField, REASSIGN_FIELDS } from '@/lib/reassign'
import { requirePerm } from '@/lib/session'

/** FR-052: move the ticked bookings to another person. The change-history trigger keeps the previous value on each booking. */
export async function bulkReassign(fd: FormData) {
  const { sb } = await requirePerm('admin.reassign')
  const field = fd.get('field')
  const from = String(fd.get('from') ?? '')
  const to = String(fd.get('to') ?? '')
  const ids = fd.getAll('booking').map(String).filter(Boolean)
  const back = `/admin/reassign?field=${String(field)}&from=${encodeURIComponent(from)}&scope=${encodeURIComponent(String(fd.get('scope') ?? ''))}`
  const fail = (m: string): never => redirect(`${back}&error=${encodeURIComponent(m)}`)
  if (!isReassignField(field)) fail('Choose what to reassign')
  const f = field as keyof typeof REASSIGN_FIELDS
  if (!to) fail('Choose who gets the bookings')
  if (to === from) fail('Choose a different person to move the bookings to')
  if (ids.length === 0) fail('Tick at least one booking')
  if (ids.length > 1000) fail('Move at most 1,000 bookings at a time')
  const { data: target } = await sb.from('app_users').select('id,display_name,active,role').eq('id', to).maybeSingle()
  if (!target?.active || !target.role) fail('That person is switched off or has no role')
  // Only rows still held by `from` move, so a booking someone reassigned meanwhile is left alone.
  let q = sb.from('bookings').update({ [f]: to }).in('id', ids)
  q = from === 'none' ? q.is(f, null) : q.eq(f, from)
  const { data, error } = await q.select('id')
  if (error) fail(error.message)
  const moved = data?.length ?? 0
  await sb.rpc('log_event', { p_type: 'bulk_reassign', p_detail: { field: f, from: from === 'none' ? null : from, to, count: moved } })
  revalidatePath('/bookings')
  revalidatePath('/admin/reassign')
  const skipped = ids.length - moved
  redirect(`${back}&saved=${encodeURIComponent(`${moved} booking${moved === 1 ? '' : 's'} moved to ${target!.display_name}.${skipped ? ` ${skipped} had already changed and were left alone.` : ''}`)}`)
}

/** Bulk action on the Bookings list: move the ticked bookings to one person, whoever holds them now. History keeps the old value. */
export async function reassignSelected(fd: FormData) {
  const { sb } = await requirePerm('admin.reassign')
  const field = fd.get('field')
  const to = String(fd.get('to') ?? '')
  const ids = fd.getAll('booking').map(String).filter(Boolean)
  const ret = String(fd.get('ret') ?? '/bookings')
  const back = ret.startsWith('/bookings') ? ret : '/bookings'
  const join = back.includes('?') ? '&' : '?'
  const fail = (m: string): never => redirect(`${back}${join}error=${encodeURIComponent(m)}`)
  if (!isReassignField(field)) fail('Choose Sales agent or Ops owner')
  if (!to) fail('Choose who gets the bookings')
  if (ids.length === 0) fail('Tick at least one booking')
  if (ids.length > 1000) fail('Move at most 1,000 bookings at a time')
  const { data: target } = await sb.from('app_users').select('id,display_name,active,role').eq('id', to).maybeSingle()
  if (!target?.active || !target.role) fail('That person is switched off or has no role')
  const f = field as keyof typeof REASSIGN_FIELDS
  const { data, error } = await sb.from('bookings').update({ [f]: to }).in('id', ids).select('id')
  if (error) fail('The bookings could not be moved. Try again.')
  const moved = data?.length ?? 0
  await sb.rpc('log_event', { p_type: 'bulk_reassign', p_detail: { field: f, from: null, to, count: moved, source: 'bookings_list' } })
  revalidatePath('/bookings')
  redirect(`${back}${join}saved=${encodeURIComponent(`${moved} booking${moved === 1 ? '' : 's'}: ${REASSIGN_FIELDS[f].toLowerCase()} is now ${target!.display_name}.`)}`)
}
