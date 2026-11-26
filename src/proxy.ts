import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

export function proxy(request: NextRequest) {
  // HTTPS only: the host redirects plain http already; this is the app's own check behind the proxy.
  if (process.env.NODE_ENV === 'production' && request.headers.get('x-forwarded-proto') === 'http') {
    const url = request.nextUrl.clone()
    url.protocol = 'https:'
    url.port = ''
    return NextResponse.redirect(url, 308)
  }
  return updateSession(request)
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] }
