import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { IDLE_MS, isActivity, MAX_MS, sessionState } from '../session-timeout'

/** Refreshes the session cookie and sends signed-out visitors to /login. Authorisation itself is in the database (RLS). */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  const { data: { user } } = await supabase.auth.getUser()
  const path = request.nextUrl.pathname
  if (user) {
    // Idle and absolute session limits, enforced here on every request so a stolen or forgotten session cannot outlive them.
    const now = Date.now()
    const lastSeen = Number(request.cookies.get('last_seen')?.value) || null
    const state = sessionState({ now, lastSeen, signedAt: Date.parse(user.last_sign_in_at ?? '') || null, idleMs: IDLE_MS, maxMs: MAX_MS })
    if (state !== 'ok') {
      await supabase.rpc('log_event', { p_type: state === 'max' ? 'sign_out_max_session' : 'sign_out_idle' })
      await supabase.auth.signOut({ scope: 'local' })
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      url.search = `?error=${state === 'max' ? 'maxsession' : 'timeout'}`
      const out = NextResponse.redirect(url)
      response.cookies.getAll().forEach((c) => out.cookies.set(c))   // carries the cleared sign-in cookies
      out.cookies.delete('last_seen')
      return out
    }
    // Link prefetching and the bell's own checks are not activity; everything else keeps the session alive.
    const prefetch = !!request.headers.get('next-router-prefetch') || request.headers.get('purpose') === 'prefetch'
    if (isActivity(path, prefetch) && (!lastSeen || now - lastSeen > 30_000)) {
      response.cookies.set('last_seen', String(now), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: Math.ceil(MAX_MS / 1000) })
    }
  }
  const open = path === '/' || path === '/login' || path === '/privacy' || path === '/terms' || path === '/icon.png' || path.startsWith('/auth/') || path === '/api/insightly' || path === '/api/backup' || path === '/api/insightly/sweep' // these carry their own secret
  if (!user && !open) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    return NextResponse.redirect(url)
  }
  return response
}
