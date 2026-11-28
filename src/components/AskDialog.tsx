'use client'
import { useRef, useState } from 'react'

type Ask = { title: string; body: React.ReactNode; confirm: string; danger?: boolean; reason?: string }

/**
 * A pop-up question that a client component can wait on: `await ask({...})` resolves to true (confirmed), the typed
 * reason when `reason` is set, or null when the person cancels. Render `dialog` once in the component.
 */
export function useAsk() {
  const ref = useRef<HTMLDialogElement>(null)
  const done = useRef<((v: string | true | null) => void) | null>(null)
  const [q, setQ] = useState<Ask | null>(null)
  const [text, setText] = useState('')

  const finish = (v: string | true | null) => { done.current?.(v); done.current = null; ref.current?.close(); setQ(null) }
  const ask = (a: Ask) => new Promise<string | true | null>((resolve) => {
    done.current = resolve
    setText('')
    setQ(a)
    requestAnimationFrame(() => { ref.current?.showModal(); ref.current?.querySelector<HTMLElement>('textarea, [data-confirm]')?.focus() })
  })

  const dialog = (
    <dialog ref={ref} aria-label={q?.title} className="modal" onCancel={(e) => { e.preventDefault(); finish(null) }}
      onClick={(e) => { if (e.target === ref.current) finish(null) }}>
      {q && (
        <div className="grid gap-4 p-6">
          <h2 className="text-lg font-semibold">{q.title}</h2>
          <div className="text-sm grid gap-2">{q.body}</div>
          {q.reason !== undefined && (
            <div><label className="label" htmlFor="ask-reason">{q.reason}</label>
              <textarea id="ask-reason" rows={3} value={text} onChange={(e) => setText(e.target.value)} className="input" /></div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn" onClick={() => finish(null)}>Cancel</button>
            <button type="button" data-confirm className={`btn ${q.danger ? 'btn-danger' : 'btn-primary'}`} disabled={q.reason !== undefined && !text.trim()}
              onClick={() => finish(q.reason !== undefined ? text.trim() : true)}>{q.confirm}</button>
          </div>
        </div>
      )}
    </dialog>
  )
  return { ask, dialog }
}
