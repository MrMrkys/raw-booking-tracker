/**
 * Session limits (spec FR-004; OWASP Session Management: idle timeout 15-30 min for lower-risk apps, absolute timeout
 * 4-8 h for an office day, enforced on the server). Values can be changed with environment variables.
 *  - Idle: signed out after this long with no activity.
 *  - Absolute: signed out this long after signing in, however active the person is.
 */
export const IDLE_MS = (Number(process.env.SESSION_IDLE_MINUTES) || 30) * 60_000
export const MAX_MS = (Number(process.env.SESSION_MAX_HOURS) || 8) * 3_600_000
export const IDLE_WARN_MS = 2 * 60_000
export const MAX_WARN_MS = 5 * 60_000

export type SessionState = 'ok' | 'idle' | 'max'

/** lastSeen: last request the server saw (cookie). signedAt: when this sign-in happened (from the auth user). */
export function sessionState(a: { now: number; lastSeen: number | null; signedAt: number | null; idleMs: number; maxMs: number }): SessionState {
  if (a.signedAt !== null && a.now - a.signedAt > a.maxMs) return 'max'
  const last = Math.max(a.lastSeen ?? 0, a.signedAt ?? 0)   // a sign-in newer than the cookie counts as fresh activity
  if (last > 0 && a.now - last > a.idleMs) return 'idle'
  return 'ok'
}

/** Requests nobody made on purpose (link prefetches, the bell checking for tasks) must not keep a session alive. */
export const isActivity = (path: string, prefetch: boolean) => !prefetch && path !== '/api/bell'
