import type { NextConfig } from 'next'

const prod = process.env.NODE_ENV === 'production'
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''

// Next.js needs inline scripts for its own bootstrap and the theme script; everything else is limited to this site.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${prod ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${supabase ? ' ' + supabase : ''}${prod ? '' : ' ws: http://localhost:*'}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  `form-action 'self' https://accounts.google.com${supabase ? ' ' + supabase : ''}`,
  ...(prod ? ['upgrade-insecure-requests'] : []),
].join('; ')

const security = [
  ...(prod ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }] : []), // HTTPS only, for two years
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
]

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['read-excel-file'],
  experimental: {
    serverActions: { bodySizeLimit: '10mb' }, // import files
    // Reuse a page visited in the last 30 s instead of reloading it (owner, 8 Dec 2026). Saves clear it: every server
    // action calls revalidatePath, the long-running tools call router.refresh, and changing destination is a full page load.
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [
      { source: '/(.*)', headers: security },
      // Client data pages are never cached by shared caches. Built assets are fingerprinted and keep their normal caching.
      { source: '/((?!_next/static|_next/image).*)', headers: [{ key: 'Cache-Control', value: 'private, no-store' }] },
    ]
  },
}
export default config
