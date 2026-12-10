import { NextResponse, type NextRequest } from 'next/server'
import { ALLOWED_DOMAIN } from '@/lib/domain'
import { classifyProviderError, logRefusedSignIn, refusalDetail } from '@/lib/security-log'
import { supabaseServer } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl
  const ip = request.headers.get('x-forwarded-for')
  const refuse = async (detail: Record<string, unknown>) => {
    await logRefusedSignIn(detail)
    return NextResponse.redirect(`${origin}/login?error=signin`)
  }
  const code = searchParams.get('code')
  if (!code) {
    const description = searchParams.get('error_description') ?? searchParams.get('error')
    // A bare visit with no code and no error is not a sign-in attempt, so it is not logged.
    if (!description) return NextResponse.redirect(`${origin}/login?error=signin`)
    return refuse(refusalDetail(classifyProviderError(description), { method: 'google', message: description, ip }))
  }
  const sb = await supabaseServer()
  const { error } = await sb.auth.exchangeCodeForSession(code)
  if (error) return refuse(refusalDetail('code_exchange_failed', { method: 'google', message: error.message, ip }))
  const { data: { user } } = await sb.auth.getUser()
  // Second domain check, app side (the database trigger is the first). An address an admin added by name is also allowed.
  const company = !!user?.email && user.email.toLowerCase().endsWith('@' + ALLOWED_DOMAIN)
  const { data: me } = user ? await sb.from('app_users').select('external,active').eq('id', user.id).maybeSingle() : { data: null }
  if (!user?.email || !(company || (me?.external && me.active))) {
    await sb.auth.signOut()
    return refuse(refusalDetail('not_company_or_added', { method: 'google', email: user?.email, ip }))
  }
  await sb.rpc('log_event', { p_type: 'sign_in' })
  const res = NextResponse.redirect(`${origin}/dashboard`)
  res.cookies.delete('dest') // every sign-in starts on All destinations, not the last destination used in this browser
  return res
}
