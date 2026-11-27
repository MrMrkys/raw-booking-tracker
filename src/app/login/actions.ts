'use server'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ALLOWED_DOMAIN } from '@/lib/domain'
import { logRefusedSignIn, refusalDetail } from '@/lib/security-log'
import { supabaseServer } from '@/lib/supabase/server'

export async function signInWithGoogle(fd?: FormData) {
  const other = fd?.get('other') === '1'   // an address an admin added by name, such as a Gmail account
  const sb = await supabaseServer()
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    // `hd` only pre-selects the company account in Google's picker. The real check is in the callback and the database.
    options: { redirectTo: `${site}/auth/callback`, queryParams: { ...(other ? {} : { hd: ALLOWED_DOMAIN }), prompt: 'select_account' } },
  })
  if (error || !data.url) redirect('/login?error=signin')
  redirect(data.url)
}

/**
 * TEMPORARY, for trying the MVP before Google sign-in is set up. Off unless PASSWORD_LOGIN=true.
 * The company-domain rule still applies (database trigger plus the check below).
 * Remove this, the env var and the demo user once Google sign-in works.
 */
export async function signInWithPassword(fd: FormData) {
  if (process.env.PASSWORD_LOGIN !== 'true') redirect('/login?error=signin')
  const email = String(fd.get('email') ?? '').trim().toLowerCase()
  const password = String(fd.get('password') ?? '')
  const sb = await supabaseServer()
  const { error } = await sb.auth.signInWithPassword({ email, password })
  if (error) {
    await logRefusedSignIn(refusalDetail('wrong_password', { method: 'password', email, message: error.message, ip: (await headers()).get('x-forwarded-for') }))
    redirect('/login?error=signin')
  }
  await sb.rpc('log_event', { p_type: 'sign_in', p_detail: { method: 'password' } })
  redirect('/dashboard')
}

export async function signOut() {
  const sb = await supabaseServer()
  await sb.rpc('log_event', { p_type: 'sign_out' })
  await sb.auth.signOut()
  ;(await cookies()).delete('last_seen')
  redirect('/login')
}

/** Called by the idle guard in the browser when the idle or absolute limit is reached. */
export async function signOutIdle(reason: 'idle' | 'max') {
  const sb = await supabaseServer()
  await sb.rpc('log_event', { p_type: reason === 'max' ? 'sign_out_max_session' : 'sign_out_idle' })
  await sb.auth.signOut({ scope: 'local' })
  ;(await cookies()).delete('last_seen')
  redirect(`/login?error=${reason === 'max' ? 'maxsession' : 'timeout'}`)
}
