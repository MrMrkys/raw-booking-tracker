'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ALLOWED_DOMAIN } from '@/lib/domain'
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
