'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { allRoutesLabel, getDestination } from '@/lib/destination'
import { BULLETIN_KIND, isoDate, str } from '@/lib/issues'
import { pageUrl } from '@/lib/return-to'
import { requirePerm } from '@/lib/session'

const go = async (kind: 'error' | 'saved', msg: string, hash = ''): Promise<never> => redirect(`${await pageUrl('/bulletin')}${kind}=${encodeURIComponent(msg)}${hash}`)
const done = (msg: string, bulletin?: string): Promise<never> => { revalidatePath('/bulletin'); return go('saved', msg, bulletin ? `#b-${bulletin}` : '') }

function parseLine(fd: FormData, all: string) {
  const start = isoDate(str(fd, 'start_date')), end = isoDate(str(fd, 'end_date') || str(fd, 'start_date'))
  const kind = str(fd, 'kind'), place = str(fd, 'place'), message = str(fd, 'message').slice(0, 2000)
  if (!start || !end) return { error: 'Enter a valid start date' }
  if (end < start) return { error: 'The end date cannot be before the start date' }
  if (!place) return { error: 'Enter the town or location' }
  if (!message) return { error: 'Write the update' }
  if (!(kind in BULLETIN_KIND)) return { error: 'Choose a type' }
  return { data: { start_date: start, end_date: end, place, message, kind, route_label: str(fd, 'route_label') || all } }
}
const title = (fd: FormData) => str(fd, 'title').slice(0, 200)

export async function createBulletin(fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  if (!title(fd)) return go('error', 'Give the bulletin a title')
  const { data, error } = await sb.from('bulletins').insert({ title: title(fd), destination: await getDestination(), created_by: me.id, updated_by: me.id }).select('id').single()
  if (error) return go('error', error.message)
  return done('Bulletin created', data.id)
}
export async function renameBulletin(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  if (!title(fd)) return go('error', 'Give the bulletin a title')
  const { error } = await sb.from('bulletins').update({ title: title(fd), updated_by: me.id }).eq('id', id)
  if (error) return go('error', error.message)
  return done('Renamed', id)
}
export async function deleteBulletin(id: string) {
  const { sb } = await requirePerm('bookings.write')
  const { error } = await sb.from('bulletins').delete().eq('id', id)
  if (error) return go('error', error.message)
  return done('Bulletin removed (recorded in the audit log)')
}
export async function addLine(bulletinId: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const p = parseLine(fd, allRoutesLabel(await getDestination()))
  if ('error' in p) return go('error', p.error!, `#b-${bulletinId}`)
  const { error } = await sb.from('bulletin_lines').insert({ ...p.data!, bulletin_id: bulletinId, created_by: me.id, updated_by: me.id })
  if (error) return go('error', error.message, `#b-${bulletinId}`)
  return done('Line added', bulletinId)
}
export async function updateLine(id: string, bulletinId: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const p = parseLine(fd, allRoutesLabel(await getDestination()))
  if ('error' in p) return go('error', p.error!, `#b-${bulletinId}`)
  const { error } = await sb.from('bulletin_lines').update({ ...p.data!, updated_by: me.id }).eq('id', id)
  if (error) return go('error', error.message, `#b-${bulletinId}`)
  return done('Line updated', bulletinId)
}
export async function deleteLine(id: string, bulletinId: string) {
  const { sb } = await requirePerm('bookings.write')
  const { error } = await sb.from('bulletin_lines').delete().eq('id', id)
  if (error) return go('error', error.message, `#b-${bulletinId}`)
  return done('Line removed (recorded in the audit log)', bulletinId)
}
