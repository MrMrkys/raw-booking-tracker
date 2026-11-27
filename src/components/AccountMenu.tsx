'use client'
import { LogOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ThemeToggle } from './ThemeToggle'

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'

/** Account control (top right on phones so it never covers the page, lower right on desktop): a round button that opens a small panel with the name, theme switch and Sign out. */
export function AccountMenu({ name, signOutAction }: { name: string; signOutAction: () => void | Promise<void> }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLElement>('[role=dialog] button')?.focus()
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
  }, [open])

  return (
    <div ref={root} className="absolute z-40 right-3 top-3 md:fixed md:top-auto md:right-4 md:bottom-4 md:mb-[env(safe-area-inset-bottom)]">
      {open && (
        <div role="dialog" aria-label="Account" className="card raised card-strong absolute top-full mt-3 md:top-auto md:mt-0 md:bottom-full md:mb-3 right-0 w-72 max-w-[calc(100vw-24px)] overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <span aria-hidden className="grid place-items-center size-10 shrink-0 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-sm font-semibold">{initials(name)}</span>
            <div className="min-w-0"><p className="font-medium truncate">{name}</p><p className="text-xs text-muted">Signed in</p></div>
          </div>
          <div className="border-t border-line p-4">
            <p id="appearance" className="text-xs font-medium text-muted mb-2">Appearance</p>
            <ThemeToggle labelled />
          </div>
          <form action={signOutAction} className="border-t border-line p-2">
            <button className="nav-link w-full cursor-pointer"><LogOut size={15} aria-hidden /> Sign out</button>
          </form>
        </div>
      )}
      <button ref={trigger} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label={`Account menu for ${name}`} title={name}
        className="glass raised grid place-items-center size-11 rounded-full cursor-pointer text-sm font-semibold text-ink transition-colors hover:border-[var(--ink)]">
        {initials(name)}
      </button>
    </div>
  )
}
