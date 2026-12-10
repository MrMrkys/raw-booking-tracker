'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormResult } from '@/components/ActionForm'
import { DESTINATIONS } from '@/lib/destination'
import { ROLES } from '@/lib/domain'
import { requirePerm } from '@/lib/session'

/**
 * Save all: every row's role, initials, teams and On in one go. Only rows that changed are written, so the change log
 * shows real changes. Returns an error (keeping what was typed) instead of reloading when something is wrong.
 */
export async function saveAllUsers(fd: FormData): Promise<FormResult> {
  const { sb, me } = await requirePerm('admin.users')
  const ids = [...new Set([...fd.keys()].filter((k) => k.startsWith('role_')).map((k) => k.slice(5)))]
  if (!ids.length) return { error: 'Nothing to save' }
  const { data, error: readError } = await sb.from('app_users').select('id,role,active,initials,destinations').in('id', ids)
  if (readError) return { error: readError.message }
  const now = new Map(((data ?? []) as { id: string; role: string | null; active: boolean; initials: string | null; destinations: string[] }[]).map((u) => [u.id, u]))
  const changes: { id: string; role: string | null; active: boolean; initials: string | null; destinations: string[] }[] = []
  for (const id of ids) {
    const role = String(fd.get(`role_${id}`) ?? '') || null
    const active = fd.get(`active_${id}`) === 'on'
    const initials = String(fd.get(`initials_${id}`) ?? '').trim().toUpperCase() || null
    const picked = fd.getAll(`dest_${id}`)
    const destinations = DESTINATIONS.map((d) => d.id).filter((d) => picked.includes(d))
    if (role && !(ROLES as readonly string[]).includes(role)) return { error: 'Unknown role', field: `role_${id}` }
    if (id === me.id && (role !== 'admin' || !active)) return { error: 'You cannot remove your own admin access. Ask another admin', field: `role_${id}` }
    const cur = now.get(id)
    if (cur && cur.role === role && cur.active === active && (cur.initials ?? null) === initials
      && cur.destinations.length === destinations.length && destinations.every((d) => cur.destinations.includes(d))) continue
    changes.push({ id, role, active, initials, destinations })
  }
  for (const c of changes) {
    const { error } = await sb.from('app_users').update({ role: c.role, active: c.active, initials: c.initials, destinations: c.destinations }).eq('id', c.id)
    if (error) return { error: error.message, field: `role_${c.id}` }
  }
  revalidatePath('/admin/users')
  redirect('/admin/users?saved=' + encodeURIComponent(changes.length ? `Saved ${changes.length} ${changes.length === 1 ? 'person' : 'people'}` : 'No changes to save'))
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
      ? 'This person has bookings, issues, tasks or notes on record, so they cannot be deleted. Switch them off instead (untick Active, then save).'
      : error.message
    redirect('/admin/users?error=' + encodeURIComponent(msg))
  }
  revalidatePath('/admin/users')
  redirect('/admin/users?saved=User+deleted')
}
