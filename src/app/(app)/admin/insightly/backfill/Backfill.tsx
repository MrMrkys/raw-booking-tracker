'use client'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { BACKFILL_PAGE as PAGE } from '@/lib/insightly-backfill'
import { importBatch, scanPage } from './actions'

const BATCH = 8
const add = (a: Record<string, number>, b: Record<string, number>) => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v; return a }
const line = (c: Record<string, number>) => Object.entries(c).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'

/** Temporary (8 Dec 2026): reads Insightly page by page and imports the bookings for the new destinations. Preview changes nothing. */
export function Backfill() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  const run = (doImport: boolean) => start(async () => {
    const found: Record<string, number> = {}, results: Record<string, number> = {}
    let read = 0
    for (let skip = 0; ; skip += PAGE) {
      const s = await scanPage(skip)
      if (s.error) { setMsg(`Stopped: ${s.error}`); break }
      read += s.read
      for (const f of s.found) found[f.destination] = (found[f.destination] ?? 0) + 1
      if (doImport) {
        for (let i = 0; i < s.found.length; i += BATCH) {
          add(results, await importBatch(s.found.slice(i, i + BATCH).map((f) => f.id)))
          setMsg(`Read ${read} opportunities. Imported so far: ${Object.entries(results).map(([k, v]) => `${k} ${v}`).join(', ')}`)
        }
      } else setMsg(`Read ${read} opportunities. Would import: ${line(found)}`)
      if (s.read < PAGE) {
        setMsg(doImport
          ? `Done. Read ${read}. Results: ${Object.entries(results).map(([k, v]) => `${k} ${v}`).join(', ') || 'nothing to import'}`
          : `Done. Read ${read}. Would import: ${line(found)} (${Object.values(found).reduce((a, b) => a + b, 0)} opportunities)`)
        break
      }
    }
    router.refresh()
  })
  return (
    <section className="card grid gap-3">
      <h2 className="font-semibold">Backfill new destinations</h2>
      <p className="text-sm text-muted">Imports open and won Insightly opportunities from 2027 for UK, Australia, New Zealand, ALPS, Italy, Japan and Madeira, using the same rules as the webhook. Camino routes are not touched. Safe to run again: anything already imported is skipped.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={() => run(false)} disabled={pending}>Preview</button>
        <button type="button" className="btn btn-primary" onClick={() => run(true)} disabled={pending} aria-busy={pending}>{pending ? 'Working… keep this tab open' : 'Import'}</button>
      </div>
      {msg && <p className="text-sm" role="status">{msg}</p>}
    </section>
  )
}
