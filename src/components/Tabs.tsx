'use client'
import { createContext, useContext, useId, useRef, useState } from 'react'

export type TabDef = { id: string; label: string; badge?: string | number }
type Ctx = { active: string; uid: string }
const TabCtx = createContext<Ctx>({ active: '', uid: '' })

/**
 * Tabs keep every panel mounted (hidden, not removed) so one <form> can span several panels and
 * save them together. The active tab is mirrored into ?tab= so it survives a save and can be shared.
 */
export function Tabs({ tabs, initial, children }: { tabs: TabDef[]; initial?: string; children: React.ReactNode }) {
  const uid = useId()
  const [active, setActive] = useState(tabs.some((t) => t.id === initial) ? (initial as string) : tabs[0].id)
  const list = useRef<HTMLDivElement>(null)

  const select = (id: string, focus = false) => {
    setActive(id)
    try {
      const u = new URL(window.location.href)
      u.searchParams.set('tab', id)
      window.history.replaceState(null, '', u)
    } catch {}
    if (focus) list.current?.querySelector<HTMLElement>(`[data-tab="${id}"]`)?.focus()
  }

  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === active)
    const to = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
    if (to >= 0) { e.preventDefault(); select(tabs[to].id, true) }
  }

  // A required field in a hidden tab would block the submit silently: open that tab instead.
  const onInvalid = (e: React.FormEvent) => {
    const el = e.target as HTMLInputElement
    const id = el.closest<HTMLElement>('[data-panel]')?.dataset.panel
    if (id && id !== active) { select(id); setTimeout(() => el.reportValidity?.(), 0) }
  }

  return (
    <TabCtx.Provider value={{ active, uid }}>
      <div onInvalidCapture={onInvalid}>
        <div ref={list} role="tablist" aria-label="Booking sections" onKeyDown={onKey}
          className="flex overflow-x-auto md:flex-wrap gap-1 rounded-[var(--radius-pill)] glass p-1 [scrollbar-width:thin]">
          {tabs.map((t) => {
            const on = t.id === active
            return (
              <button key={t.id} type="button" role="tab" data-tab={t.id} id={`${uid}-tab-${t.id}`} aria-selected={on} aria-controls={`${uid}-panel-${t.id}`}
                tabIndex={on ? 0 : -1} onClick={() => select(t.id)}
                className={`shrink-0 min-h-10 px-3.5 text-sm cursor-pointer whitespace-nowrap rounded-[var(--radius-pill)] transition-colors focus-visible:outline-2 focus-visible:outline-accent ${on ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold' : 'text-muted hover:text-ink hover:bg-[var(--hover)]'}`}>
                {t.label}
                {t.badge !== undefined && t.badge !== 0 && <span className="ml-1.5 chip !py-0">{t.badge}</span>}
              </button>
            )
          })}
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </TabCtx.Provider>
  )
}

export function TabPanel({ id, children }: { id: string; children: React.ReactNode }) {
  const { active, uid } = useContext(TabCtx)
  return (
    <div role="tabpanel" id={`${uid}-panel-${id}`} aria-labelledby={`${uid}-tab-${id}`} data-panel={id} hidden={active !== id} className="card p-4">
      {children}
    </div>
  )
}
