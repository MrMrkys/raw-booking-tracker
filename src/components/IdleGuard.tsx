'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

type Reason = 'idle' | 'max'
const IDLE_WARN = 2 * 60_000, MAX_WARN = 5 * 60_000, TOUCH_EVERY = 5 * 60_000, KEY = 'ra:last'
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/**
 * Browser side of the session limits. The server (proxy) is the authority; this makes an unattended screen sign itself out,
 * warns shortly before, and tells the server about real activity so a long form being typed is not cut off.
 */
export function IdleGuard({ idleMs, maxMs, signedAt, expire }: { idleMs: number; maxMs: number; signedAt: number | null; expire: (reason: Reason) => Promise<void> }) {
  const [warn, setWarn] = useState<{ reason: Reason; left: number } | null>(null)
  const last = useRef(Date.now())
  const touched = useRef(Date.now())
  const warnRef = useRef<Reason | null>(null)
  const done = useRef(false)
  const stay = useRef<HTMLButtonElement>(null)

  const end = useCallback((reason: Reason) => {
    if (done.current) return
    done.current = true
    expire(reason).catch(() => { window.location.assign(`/login?error=${reason === 'max' ? 'maxsession' : 'timeout'}`) })
  }, [expire])

  const touch = useCallback(async () => {
    touched.current = Date.now()
    try { const r = await fetch('/api/keepalive', { method: 'POST' }); if (r.redirected || !r.ok) end('idle') } catch {}
  }, [end])

  useEffect(() => {
    const remember = (n: number) => { last.current = n; try { localStorage.setItem(KEY, String(n)) } catch {} }
    remember(Date.now())
    const mark = () => {
      if (warnRef.current === 'idle') return                     // once the warning shows, only the button counts
      const n = Date.now()
      if (n - last.current < 5000) return
      remember(n)
      if (n - touched.current > TOUCH_EVERY) void touch()
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'] as const
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }))
    const tick = () => {
      const now = Date.now()
      try { const s = Number(localStorage.getItem(KEY)); if (s > last.current) last.current = s } catch {}   // another tab was active
      const idleLeft = idleMs - (now - last.current)
      const maxLeft = signedAt ? signedAt + maxMs - now : Infinity
      if (maxLeft <= 0) return end('max')
      if (idleLeft <= 0) return end('idle')
      const next = maxLeft <= MAX_WARN ? { reason: 'max' as Reason, left: maxLeft } : idleLeft <= IDLE_WARN ? { reason: 'idle' as Reason, left: idleLeft } : null
      warnRef.current = next?.reason ?? null
      setWarn(next)
    }
    const id = setInterval(tick, 1000)
    return () => { clearInterval(id); events.forEach((e) => window.removeEventListener(e, mark)) }
  }, [idleMs, maxMs, signedAt, end, touch])

  useEffect(() => { if (warn?.reason === 'idle') stay.current?.focus() }, [warn?.reason])

  if (!warn) return null
  const stayIn = async () => { const n = Date.now(); last.current = n; try { localStorage.setItem(KEY, String(n)) } catch {}; warnRef.current = null; setWarn(null); await touch() }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby="idle-t" aria-describedby="idle-d" className="card card-strong raised w-full max-w-sm p-5">
        <h2 id="idle-t" className="text-base font-semibold">{warn.reason === 'idle' ? 'Still there?' : 'Your session is ending'}</h2>
        <p id="idle-d" className="mt-2 text-muted">
          {warn.reason === 'idle'
            ? <>You will be signed out in <strong className="tabular-nums text-ink">{clock(warn.left)}</strong> because of inactivity.</>
            : <>For security, sessions have a time limit. You will be signed out in <strong className="tabular-nums text-ink">{clock(warn.left)}</strong>. Save your work, then sign in again.</>}
        </p>
        <div className="mt-4 flex gap-2">
          {warn.reason === 'idle' && <button ref={stay} type="button" onClick={stayIn} className="btn btn-primary">Stay signed in</button>}
          <button type="button" onClick={() => end(warn.reason)} className="btn">Sign out now</button>
        </div>
      </div>
    </div>
  )
}
