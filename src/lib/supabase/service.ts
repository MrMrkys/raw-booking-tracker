import { createClient } from '@supabase/supabase-js'

/** Service-key client: bypasses RLS. Server-only; callers must check permissions first. */
export function serviceClient() {
  const key = process.env.APP_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) throw new Error('Server is not configured: the service key is missing')
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false } })
}
