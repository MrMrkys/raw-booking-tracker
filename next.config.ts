import type { NextConfig } from 'next'

const config: NextConfig = {
  serverExternalPackages: ['read-excel-file'],
  experimental: { serverActions: { bodySizeLimit: '10mb' } }, // import files
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'Cache-Control', value: 'private, no-store' }, // client data: never cached by shared caches
      ],
    }]
  },
}
export default config
