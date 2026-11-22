'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ROLES } from '@/lib/domain'
import { requirePerm } from '@/lib/session'

export async function saveUser(userId: string, fd: FormData) {
  const { sb, me } = await requirePerm('admin.users')
  const role = String(fd.get('role') ?? '') || null
  const active = fd.get('active') === 'on'
  const initials = String(fd.get('initials') ?? '').trim().toUpperCase() || null
  if (role && !(ROLES as readonly string[]).includes(role)) redirect('/admin/users?error=Unknown+role')
  // Guard against locking everyone out: admins cannot demote or switch off themselves.
  if (userId === me.id && (role !== 'admin' || !active)) redirect('/admin/users?error=' + encodeURIComponent('You cannot remove your own admin access. Ask another admin.'))
  const { error } = await sb.from('app_users').update({ role, active, initials }).eq('id', userId)
  if (error) redirect('/admin/users?error=' + encodeURIComponent(error.message))
  revalidatePath('/admin/users')
  redirect('/admin/users?saved=Saved')
}
