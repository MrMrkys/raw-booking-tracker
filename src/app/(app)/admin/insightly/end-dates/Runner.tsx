'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { endDatesNext, type EndCounts } from './actions'

const LABELS: [keyof EndCounts, string][] = [['filled', 'filled'], ['would_fill', 'would fill'], ['blank', 'blank in Insightly'], ['before_start', 'end before start'], ['start_differs', 'start date differs in Insightly'], ['no_link', 'no Insightly link'], ['unchanged', 'already up to date'], ['failed', 'failed']]
const line = (c: EndCounts) => LABELS.filter(([k]) => c[k]).map(([k, l]) => `${c[k]} ${l}`).join(', ') || 'nothing to do'

/** Temporary (9 Dec 2026): fills the trip end date on existing bookings from Insightly. Check changes nothing. */
export function Runner() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)
  // Saved messages fade after a while; errors stay.
  useEffect(() => {
    if (!msg || msg.error || pending) return
    const t = setTimeout(() => setMsg(null), 8000)
    return () => clearTimeout(t)
  }, [msg, pending])
  const run = (dry: boolean) => {
    if (!dry && !window.confirm('Fill the end date on every booking that has none, using Insightly? Existing end dates are not changed.')) return
    start(async () => {
      const total: EndCounts = {}
      let cursor: string | null = null
      let firstError: string | undefined
      try {
        do {
          const r = await endDatesNext(cursor, dry)
          for (const [k, v] of Object.entries(r.counts)) total[k as keyof EndCounts] = (total[k as keyof EndCounts] ?? 0) + v
          if (r.error) { setMsg({ text: `Stopped: ${r.error}. So far: ${line(total)}`, error: true }); break }
          firstError ??= r.firstError
          cursor = r.cursor
          // A run with failures keeps its message on screen, with the first reason, like other errors.
          setMsg({ text: `${cursor ? 'Working… ' : 'Done. '}${line(total)}${firstError ? `. First failure: ${firstError}` : ''}`, error: !cursor && !!firstError })
        } while (cursor)
      } catch (e) {
        setMsg({ text: `Stopped: ${e instanceof Error ? e.message : 'the request failed'}. So far: ${line(total)}`, error: true })
      }
      router.refresh()
    })
  }
  return (
    <section className="card grid gap-3">
      <h2 className="font-semibold">Trip end dates</h2>
      <p className="text-sm text-muted">Fills the end date on bookings that have none, from their Insightly opportunity. Check shows what would change without saving. Safe to run again: bookings that already have an end date are skipped.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={() => run(true)} disabled={pending}>Check (dry run)</button>
        <button type="button" className="btn btn-primary" onClick={() => run(false)} disabled={pending} aria-busy={pending}>{pending ? 'Working… keep this tab open' : 'Fill end dates'}</button>
      </div>
      {msg && <p className="text-sm" role="status">{msg.text}</p>}
    </section>
  )
}
