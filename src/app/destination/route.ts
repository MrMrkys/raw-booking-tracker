import { NextResponse, type NextRequest } from 'next/server'
import { isDestination, safeBack } from '@/lib/destination'

/** Remembers the chosen walk destination, then returns to the page the person was on. */
export function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get('to')
  const res = NextResponse.redirect(new URL(safeBack(req.nextUrl.searchParams.get('back')), req.url))
  if (isDestination(to)) res.cookies.set('dest', to, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  return res
}
