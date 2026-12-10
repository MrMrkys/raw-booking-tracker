import { NextRequest } from 'next/server'
import { expect, it, vi } from 'vitest'

let email = 'a@rawtravel.com'
vi.mock('@/lib/supabase/server', () => ({
  supabaseServer: async () => ({
    auth: { exchangeCodeForSession: async () => ({ error: null }), getUser: async () => ({ data: { user: { id: '1', email } } }), signOut: async () => ({}) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
    rpc: async () => ({}),
  }),
}))
vi.mock('@/lib/security-log', () => ({ classifyProviderError: () => '', logRefusedSignIn: async () => {}, refusalDetail: () => ({}) }))

const signIn = async () => (await import('@/app/auth/callback/route')).GET(new NextRequest('http://localhost/auth/callback?code=x'))

it('signing in forgets the last destination, so the dashboard opens on All destinations', async () => {
  const res = await signIn()
  expect(res.headers.get('location')).toBe('http://localhost/dashboard')
  expect(res.cookies.get('dest')?.value).toBe('')
})
it('a refused sign-in is sent back to the login page', async () => {
  email = 'a@example.com'
  expect((await signIn()).headers.get('location')).toBe('http://localhost/login?error=signin')
})
