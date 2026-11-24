'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { BULLETIN_KIND, isoDate, str } from '@/lib/issues'
import { requirePerm } from '@/lib/session'

const go = (kind: 'error' | 'saved', msg: string): never => redirect(`/bulletin?${kind}=${encodeURIComponent(msg)}`)

function parse(fd: FormData) {
  const start = isoDate(str(fd, 'start_date')), end = isoDate(str(fd, 'end_date') || str(fd, 'start_date'))
  const kind = str(fd, 'kind'), place = str(fd, 'place'), message = str(fd, 'message').slice(0, 2000)
  if (!start || !end) return { error: 'Enter a valid start date' }
  if (end < start) return { error: 'The end date cannot be before the start date' }
  if (!place) return { error: 'Enter the destination' }
  if (!message) return { error: 'Write the update' }
  if (!(kind in BULLETIN_KIND)) return { error: 'Choose a type' }
  return { data: { start_date: start, end_date: end, place, message, kind, route_label: str(fd, 'route_label') || 'All Camino routes' } }
}

export async function createPost(fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const p = parse(fd)
  if ('error' in p) return go('error', p.error!)
  const { error } = await sb.from('bulletin_posts').insert({ ...p.data!, created_by: me.id, updated_by: me.id })
  if (error) return go('error', error.message)
  revalidatePath('/bulletin')
  return go('saved', 'Posted')
}
export async function updatePost(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const p = parse(fd)
  if ('error' in p) return go('error', p.error!)
  const { error } = await sb.from('bulletin_posts').update({ ...p.data!, updated_by: me.id }).eq('id', id)
  if (error) return go('error', error.message)
  revalidatePath('/bulletin')
  return go('saved', 'Updated')
}
export async function deletePost(id: string) {
  const { sb } = await requirePerm('bookings.write')
  const { error } = await sb.from('bulletin_posts').delete().eq('id', id)
  if (error) return go('error', error.message)
  revalidatePath('/bulletin')
  return go('saved', 'Removed (recorded in the audit log)')
}
