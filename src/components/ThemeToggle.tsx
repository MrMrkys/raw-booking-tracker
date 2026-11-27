'use client'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

type Pref = 'system' | 'light' | 'dark'
const OPTIONS: { value: Pref; label: string; short: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'Match device', short: 'Auto', Icon: Monitor },
  { value: 'light', label: 'Light', short: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', short: 'Dark', Icon: Moon },
]

const read = (): Pref => {
  try { const t = localStorage.getItem('theme'); return t === 'light' || t === 'dark' ? t : 'system' } catch { return 'system' }
}

/** System / Light / Dark. The choice is kept in this browser and applied as data-theme on <html> (see the script in the root layout). */
export function ThemeToggle({ labelled = false }: { labelled?: boolean }) {
  const [pref, setPref] = useState<Pref>('system')
  useEffect(() => {
    setPref(read())
    const sync = () => setPref(read())
    window.addEventListener('themechange', sync)
    return () => window.removeEventListener('themechange', sync)
  }, [])

  const choose = (v: Pref) => {
    try { v === 'system' ? localStorage.removeItem('theme') : localStorage.setItem('theme', v) } catch {}
    if (v === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = v
    setPref(v)
    window.dispatchEvent(new Event('themechange'))
  }

  return (
    <div role="group" aria-label="Colour theme" className={`${labelled ? 'grid grid-cols-3 w-full' : 'inline-flex'} rounded-[var(--radius-pill)] border p-0.5 gap-0.5 bg-[var(--field)]`} style={{ borderColor: 'var(--line-strong)' }}>
      {OPTIONS.map(({ value, label, short, Icon }) => (
        <button key={value} type="button" onClick={() => choose(value)} aria-pressed={pref === value} aria-label={label} title={label}
          className={`inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-pill)] cursor-pointer transition-colors text-sm ${labelled ? 'min-h-9 px-2' : 'size-8'} ${pref === value ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium' : 'text-muted hover:text-ink hover:bg-[var(--hover)]'}`}>
          <Icon size={15} aria-hidden />{labelled && short}
        </button>
      ))}
    </div>
  )
}
