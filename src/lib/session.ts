import { redirect } from 'next/navigation'
import { cache } from 'react'
import { supabaseServer } from './supabase/server'
import type { StaffUser } from './types'

export const getSession = cache(async () => {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return null
  const [{ data: me }, { data: perms }] = await Promise.all([
    sb.from('app_users').select('id,email,display_name,initials,role,active,destinations').eq('id', user.id).maybeSingle<StaffUser>(),
    sb.rpc('my_permissions'),
  ])
  return { sb, user, me, perms: new Set<string>((perms as string[] | null) ?? []) }
})

/** Signed in, active, has a role. Everything behind the app shell calls this. */
export async function requireUser() {
  const s = await getSession()
  if (!s) redirect('/login')
  if (!s.me || !s.perms.has('bookings.read')) redirect('/no-access')
  return { ...s, me: s.me }
}

/** Server-side permission check for Server Actions and admin pages (FR-004). */
export async function requirePerm(perm: string) {
  const s = await requireUser()
  if (!s.perms.has(perm)) throw new Error('You do not have permission to do this')
  return s
}
