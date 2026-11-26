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

export async function inviteUser(fd: FormData) {
  const { sb, me } = await requirePerm('admin.users')
  const email = String(fd.get('email') ?? '').trim().toLowerCase()
  const name = String(fd.get('display_name') ?? '').trim()
  const role = String(fd.get('role') ?? '')
  const initials = String(fd.get('initials') ?? '').trim().toUpperCase() || null
  const fail = (m: string): never => redirect('/admin/users?add=1&error=' + encodeURIComponent(m))
  if (!name) fail('Enter the name')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Enter a valid email address')
  if (!(ROLES as readonly string[]).includes(role)) fail('Choose a role')
  const { data: existing } = await sb.from('app_users').select('id').eq('email', email).maybeSingle()
  if (existing) fail('That person already has an account. Change their role in the list.')
  const { error } = await sb.from('user_invites').upsert({ email, display_name: name, role, initials, invited_by: me.id })
  if (error) fail(error.message)
  await sb.rpc('log_event', { p_type: 'user_invite', p_detail: { email, role } })
  revalidatePath('/admin/users')
  redirect('/admin/users?saved=' + encodeURIComponent(`${name} added. They get the ${role.replace('_', ' ')} role when they first sign in with ${email}.`))
}

export async function removeInvite(email: string) {
  const { sb } = await requirePerm('admin.users')
  const { error } = await sb.from('user_invites').delete().eq('email', email)
  if (error) redirect('/admin/users?error=' + encodeURIComponent(error.message))
  revalidatePath('/admin/users')
  redirect('/admin/users?saved=Invitation+removed')
}

export async function deleteUser(userId: string) {
  const { sb } = await requirePerm('admin.users')
  const { error } = await sb.rpc('delete_user', { p_id: userId })
  if (error) {
    const msg = error.message.includes('HAS_RECORDS')
      ? 'This person has bookings, issues, tasks or notes on record, so they cannot be deleted. Switch them off instead (untick On, then save).'
      : error.message
    redirect('/admin/users?error=' + encodeURIComponent(msg))
  }
  revalidatePath('/admin/users')
  redirect('/admin/users?saved=User+deleted')
}
