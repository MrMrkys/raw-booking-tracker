'use client'
import { useEffect, useState } from 'react'

/** Copies `text`. The result is read out, and "Copied" clears itself after 2 seconds; a failure stays on screen. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (msg !== 'Copied') return
    const h = setTimeout(() => setMsg(''), 2000)
    return () => clearTimeout(h)
  }, [msg])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setMsg('Copied')
    } catch { setMsg('Could not copy. Select the text and copy it.') }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn" onClick={copy}>{label}</button>
      <span aria-live="polite" className="text-sm text-muted">{msg}</span>
    </span>
  )
}
