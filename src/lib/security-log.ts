import { createClient } from '@supabase/supabase-js'

/** FR-101: why a sign-in was refused. The login page always shows one generic message; only admins see the reason, in the security log. */
export type RefusalReason = 'not_allowed_domain' | 'provider_error' | 'code_exchange_failed' | 'wrong_password' | 'not_company_or_added'

/** Supabase sends the user back with ?error_description=... when the database trigger refuses a new account. */
export function classifyProviderError(description: string | null): RefusalReason {
  return /database error saving new user|rawtravel\.com|may sign in/i.test(description ?? '') ? 'not_allowed_domain' : 'provider_error'
}

/** Keeps the log readable and bounded: lower-cased email, at most 200 characters of any free text. */
export function refusalDetail(reason: RefusalReason, input: { method: 'google' | 'password'; email?: string | null; message?: string | null; ip?: string | null }) {
  const clip = (s: string | null | undefined) => (s ? s.slice(0, 200) : undefined)
  return Object.fromEntries(Object.entries({
    reason, method: input.method, email: clip(input.email?.trim().toLowerCase()), message: clip(input.message), ip: clip(input.ip?.split(',')[0].trim()),
  }).filter(([, v]) => v))
}

/** Written with the service key because the person is not signed in, so log_event() would refuse them. Never throws: logging must not block the redirect. */
export async function logRefusedSignIn(detail: Record<string, unknown>) {
  const key = process.env.APP_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) return
  try {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false } })
    await sb.from('audit_events').insert({ event_type: 'sign_in_refused', detail })
  } catch { /* the sign-in is refused either way */ }
}
