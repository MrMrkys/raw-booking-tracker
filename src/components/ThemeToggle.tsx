'use client'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

type Pref = 'system' | 'light' | 'dark'
const OPTIONS: { value: Pref; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'Match device', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
]

const read = (): Pref => {
  try { const t = localStorage.getItem('theme'); return t === 'light' || t === 'dark' ? t : 'system' } catch { return 'system' }
}

/** System / Light / Dark. The choice is kept in this browser and applied as data-theme on <html> (see the script in the root layout). */
export function ThemeToggle() {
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
    <div role="group" aria-label="Colour theme" className="inline-flex rounded-md border p-0.5 gap-0.5 bg-[var(--glass-strong)]" style={{ borderColor: 'var(--line-strong)' }}>
      {OPTIONS.map(({ value, label, Icon }) => (
        <button key={value} type="button" onClick={() => choose(value)} aria-pressed={pref === value} aria-label={label} title={label}
          className={`inline-grid place-items-center size-8 rounded-sm cursor-pointer transition-colors ${pref === value ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-muted hover:text-ink hover:bg-[var(--hover)]'}`}>
          <Icon size={15} aria-hidden />
        </button>
      ))}
    </div>
  )
}
