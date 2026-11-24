import { NextResponse, type NextRequest } from 'next/server'
import { ALLOWED_DOMAIN } from '@/lib/domain'
import { supabaseServer } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl
  const code = searchParams.get('code')
  if (!code) return NextResponse.redirect(`${origin}/login?error=failed`)
  const sb = await supabaseServer()
  const { error } = await sb.auth.exchangeCodeForSession(code)
  if (error) return NextResponse.redirect(`${origin}/login?error=failed`)
  const { data: { user } } = await sb.auth.getUser()
  // Second domain check, app side (the database trigger is the first).
  if (!user?.email || !user.email.toLowerCase().endsWith('@' + ALLOWED_DOMAIN)) {
    await sb.auth.signOut()
    return NextResponse.redirect(`${origin}/login?error=domain`)
  }
  await sb.rpc('log_event', { p_type: 'sign_in' })
  return NextResponse.redirect(`${origin}/dashboard`)
}
