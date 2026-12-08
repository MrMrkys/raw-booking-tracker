'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isDestination } from '@/lib/destination'
import { requirePerm } from '@/lib/session'

const done = (kind: 'error' | 'saved', msg: string): never => redirect(`/admin/routes?${kind}=${encodeURIComponent(msg)}`)

export async function saveRoute(id: string, fd: FormData) {
  const { sb } = await requirePerm('admin.routes')
  const name = String(fd.get('name') ?? '').trim()
  if (!name) return done('error', 'A route needs a name')
  const destination = fd.get('destination')
  if (!isDestination(destination)) return done('error', 'Choose the destination this route belongs to')
  const { error } = await sb.from('routes').update({ name, code_prefix: String(fd.get('code_prefix') ?? '').trim() || null, active: fd.get('active') === 'on', destination }).eq('id', id)
  revalidatePath('/admin/routes')
  return error ? done('error', error.message) : done('saved', 'Saved')
}

export async function addRoute(fd: FormData) {
  const { sb } = await requirePerm('admin.routes')
  const name = String(fd.get('name') ?? '').trim()
  if (!name) return done('error', 'A route needs a name')
  const destination = fd.get('destination')
  if (!isDestination(destination)) return done('error', 'Choose the destination this route belongs to')
  const { error } = await sb.from('routes').insert({ name, code_prefix: String(fd.get('code_prefix') ?? '').trim() || null, destination })
  revalidatePath('/admin/routes')
  return error ? done('error', error.code === '23505' ? 'That route already exists' : error.message) : done('saved', 'Route added')
}
