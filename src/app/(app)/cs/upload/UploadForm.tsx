'use client'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import type { UploadResult } from '@/lib/cs-import'
import { uploadSheet } from '../actions'

const LABEL: Record<string, string> = { cs_list: 'Welcome, Thank you and Camino', cs_log: 'Notification log', cs_triage: 'Triage', cs_work: 'Daily productivity' }
const KEY = 'cs-upload-names' // who each sheet name is, remembered in this browser for the next upload
const n = (v: number) => v.toLocaleString('en-AU')
const remembered = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }

export function UploadForm() {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [result, setResult] = useState<UploadResult | null>(null)
  const [pending, start] = useTransition()

  const run = (f: File, who: Record<string, string>, save: boolean) => start(async () => {
    const fd = new FormData()
    fd.set('file', f)
    fd.set('names', JSON.stringify(who))
    if (save) fd.set('save', '1')
    let r: UploadResult
    try { r = await uploadSheet(fd) } catch { r = { error: 'The upload did not finish. Check your connection and try again' } }
    if ('error' in r) return setResult(r)
    if (save) {
      try { localStorage.setItem(KEY, JSON.stringify({ ...remembered(), ...who })) } catch { /* private browsing: not remembered */ }
      return router.push(`/cs?saved=${encodeURIComponent('Sheet uploaded')}`)
    }
    setNames(r.names)
    setResult(r)
  })
  const ok = result && !('error' in result) ? result : null
  const changes = ok ? Object.values(ok.counts).reduce((a, c) => a + c.new + c.changed, 0) : 0

  return (
    <div className="grid gap-4" aria-busy={pending}>
      <div><label className="label" htmlFor="sheet">Spreadsheet</label>
        <input id="sheet" type="file" accept=".xlsx" disabled={pending} className="input !h-auto py-2" onChange={(e) => {
          const f = e.target.files?.[0] ?? null
          setFile(f); setResult(null)
          if (f) run(f, remembered(), false)
        }} /></div>
      <p role="status" className="text-sm text-muted">{pending ? (ok ? 'Saving…' : 'Reading the sheet…') : ''}</p>
      {result && 'error' in result && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">{result.error}</p>}
      {ok && file && (
        <>
          {ok.missing.length > 0 && <p role="alert" className="text-warn">Not found in this file: {ok.missing.join(', ')}. The rest can still be uploaded.</p>}
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className="th">Goes to</th><th className="th text-right">New</th><th className="th text-right">Changed</th><th className="th text-right">Unchanged</th><th className="th text-right">Edited in RAW, left alone</th></tr></thead>
              <tbody>{Object.entries(ok.counts).map(([k, c]) => <tr key={k}><td className="td">{LABEL[k] ?? k}</td>{[c.new, c.changed, c.total - c.new - c.changed - c.kept, c.kept].map((v, i) => <td key={i} className="td text-right tabular-nums">{n(v)}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {ok.unreadable.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-warn">{ok.unreadable.length} {ok.unreadable.length === 1 ? 'row' : 'rows'} could not be read and will be left out</summary><ul className="mt-2 list-disc pl-5">{ok.unreadable.slice(0, 100).map((u) => <li key={u}>{u}</li>)}</ul></details>}
          <fieldset className="card grid gap-3 p-4">
            <legend className="sr-only">Names</legend>
            <p className="font-semibold">Match the sheet’s names to RAW’s</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.keys(ok.names).sort().map((k, i) => (
                <div key={k}><label className="label" htmlFor={`name-${i}`}>{k}</label>
                  <select id={`name-${i}`} value={names[k] ?? k} disabled={pending} onChange={(e) => setNames({ ...names, [k]: e.target.value })} className="input">
                    <option value={k}>Keep “{k}”</option>
                    {ok.users.filter((u) => u !== k).map((u) => <option key={u} value={u}>{u}</option>)}
                  </select></div>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="mr-auto text-sm text-muted">Nothing is saved yet.</p>
            <button type="button" disabled={pending} onClick={() => run(file, names, true)} className="btn btn-primary">{changes ? `Save ${n(changes)} rows` : 'Save'}</button>
          </div>
        </>
      )}
    </div>
  )
}
