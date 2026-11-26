'use client'
import { CircleCheck, Pencil, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'

// Icons are chosen by name because a server page cannot pass a component to a client component.
const ICONS = { edit: Pencil, delete: Trash2, resolve: CircleCheck, reopen: RotateCcw, add: Plus, save: Save }
export type IconName = keyof typeof ICONS
type Tone = 'ok' | 'bad' | undefined
const cls = (tone: Tone) => `icon-btn ${tone === 'ok' ? 'icon-btn-ok' : tone === 'bad' ? 'icon-btn-bad' : ''}`

/** An icon link with a hover label, for actions that open a panel (for example Edit). */
export function IconLink({ href, label, icon, tone }: { href: string; label: string; icon: IconName; tone?: Tone }) {
  const Icon = ICONS[icon]
  return <a href={href} aria-label={label} data-tip={label} className={cls(tone)}><Icon size={18} aria-hidden /></a>
}

/** An icon submit button with a hover label. Put it inside a <form action={...}>. `confirm` asks before it submits. */
export function IconSubmit({ label, icon, tone, confirm, form }: { label: string; icon: IconName; tone?: Tone; confirm?: string; form?: string }) {
  const Icon = ICONS[icon]
  return (
    <button type="submit" form={form} aria-label={label} data-tip={label} className={cls(tone)}
      onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault() }}>
      <Icon size={18} aria-hidden />
    </button>
  )
}
