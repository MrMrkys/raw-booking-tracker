'use client'

import { Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

/**
 * Search box for the Help page. The page content stays server-rendered; this only hides the
 * `[data-help-item]` entries (and whole `[data-help-group]` tiles) that do not contain the words typed.
 * It is `type="search"`, so the "/" shortcut focuses it like any other list search.
 */
export function HelpSearch() {
  const [q, setQ] = useState('')
  const [none, setNone] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    const root = document.getElementById('help-content')
    if (!root) return
    const match = (el: Element, extra = '') => { const t = `${extra} ${el.textContent ?? ''}`.toLowerCase(); return words.every((w) => t.includes(w)) }
    let shown = 0
    root.querySelectorAll<HTMLElement>('[data-help-group]').forEach((g) => {
      const title = g.querySelector('h2')?.textContent ?? ''
      const items = g.querySelectorAll<HTMLElement>('[data-help-item]')
      const titleHit = words.length > 0 && words.every((w) => title.toLowerCase().includes(w))
      let any = 0
      items.forEach((i) => { const hit = !words.length || titleHit || match(i); i.hidden = !hit; if (hit) any++ })
      g.hidden = items.length > 0 && any === 0
      if (!g.hidden) shown++
    })
    root.toggleAttribute('data-searching', words.length > 0)
    document.getElementById('help-jump')?.toggleAttribute('hidden', words.length > 0)
    setNone(words.length > 0 && shown === 0)
  }, [q])

  return (
    <div className="grid gap-2">
      <label className="relative block">
        <span className="sr-only">Search help</span>
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input ref={ref} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ('') }} placeholder="Search help, for example “paid in full” or “undo”" className="input w-full !pl-9" />
      </label>
      <p role="status" className="text-muted" hidden={!none}>Nothing in Help matches “{q}”. Try a shorter word.</p>
    </div>
  )
}
