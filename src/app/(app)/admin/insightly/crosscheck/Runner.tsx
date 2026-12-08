'use client'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import type { Progress } from './actions'

/** Repeats a batch action until nothing is left, showing progress. Stops on the first error. */
export function Runner({ label, run, disabled }: { label: string; run: () => Promise<Progress>; disabled?: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  const go = () => start(async () => {
    let done = 0, failed = 0
    for (;;) {
      const p = await run()
      if (p.error) { setMsg(p.error); break }
      done += p.done; failed += p.failed
      setMsg(`${done} done${failed ? `, ${failed} failed` : ''}, ${p.left} left`)
      if (!p.done || !p.left) break
    }
    router.refresh()
  })
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className="btn btn-primary" onClick={go} disabled={pending || disabled} aria-busy={pending}>{pending ? 'Working…' : label}</button>
      {msg && <span className="text-sm text-muted" role="status">{msg}</span>}
    </span>
  )
}
