import { NextResponse, type NextRequest } from 'next/server'
import { isDestination, safeBack } from '@/lib/destination'

/** Remembers the chosen walk destination for this browser session (a session cookie, so each new visit starts at the picker), then returns to the page the person was on. */
export function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get('to')
  const res = NextResponse.redirect(new URL(safeBack(req.nextUrl.searchParams.get('back')), req.url))
  if (isDestination(to)) res.cookies.set('dest', to, { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
  return res
}
