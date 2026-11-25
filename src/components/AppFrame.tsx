'use client'
import { Download, FileUp, LayoutDashboard, ListChecks, ListTodo, Map, Megaphone, MessageSquareWarning, PanelLeftClose, PanelLeftOpen, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'

const ICONS = { dashboard: LayoutDashboard, bookings: ListChecks, issues: MessageSquareWarning, bulletin: Megaphone, tasks: ListTodo, users: Users, routes: Map, import: FileUp, export: Download }
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; download?: boolean; admin?: boolean }

/**
 * App chrome: a collapsible sidebar and the page area. Expanded shows icon + title; collapsed (desktop) shows the icon only,
 * with the title in a tooltip on hover or keyboard focus. The choice is kept in a cookie so the server renders it without a flash.
 * On phones the sidebar stays a scrolling top bar.
 */
export function AppFrame({ items, initialCollapsed, children }: { items: NavItem[]; initialCollapsed: boolean; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const [hover, setHover] = useState(false)
  const compact = collapsed && !hover
  const path = usePathname()
  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try { document.cookie = `nav=${next ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax` } catch {}
  }
  const current = (href: string) => (href === '/dashboard' ? path === href : path === href || path.startsWith(href + '/'))
  const main = items.filter((i) => !i.admin), admin = items.filter((i) => i.admin)

  const tip = (text: string) => compact && (
    <span aria-hidden className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-[var(--radius-md)] border border-[var(--glass-border)] bg-[var(--glass-strong)] px-2.5 py-1.5 text-xs text-ink opacity-0 shadow-[var(--shadow-md)] backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 md:block">{text}</span>
  )
  const link = (i: NavItem) => {
    const Icon = ICONS[i.icon]
    const cls = `nav-link group relative ${compact ? 'md:justify-center md:px-0' : ''}`
    const body = <><Icon size={18} aria-hidden className="shrink-0" /><span className={compact ? 'md:sr-only' : ''}>{i.label}</span>{tip(i.label)}</>
    return i.download
      ? <a key={i.href} href={i.href} className={cls}>{body}</a>
      : <Link key={i.href} href={i.href} aria-current={current(i.href) ? 'page' : undefined} className={cls}>{body}</Link>
  }

  return (
    <div className={`min-h-screen md:grid transition-[grid-template-columns] duration-200 ${collapsed ? 'md:grid-cols-[68px_1fr]' : 'md:grid-cols-[232px_1fr]'}`}>
      <div className="md:relative md:z-30" onMouseEnter={() => collapsed && setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => collapsed && setHover(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHover(false) }}>
      <aside className={`glass-bar border-b md:border-b-0 md:border-r p-3 md:fixed md:inset-y-0 md:left-0 md:flex md:flex-col md:overflow-hidden md:transition-[width] md:duration-150 ${compact ? 'md:w-[68px]' : 'md:w-[232px]'} ${collapsed && hover ? 'md:shadow-[var(--shadow-md)]' : ''}`}>
        <Link href="/dashboard" className={`group relative flex items-center gap-2.5 rounded-[var(--radius-md)] px-2 py-2 font-semibold tracking-tight ${compact ? 'md:justify-center' : ''}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={28} height={28} className="size-7 shrink-0 rounded-md" />
          <span className={compact ? 'md:sr-only' : ''}>RAW Travel <span className="text-muted font-normal">Bookings</span></span>
          {tip('RAW Travel Bookings')}
        </Link>
        <nav aria-label="Main" className="mt-2 flex md:flex-col gap-1 overflow-x-auto md:overflow-visible md:flex-1">
          {main.map(link)}
          {admin.length > 0 && (
            <>
              <div aria-hidden className="hidden md:block mt-3 mb-1 border-t border-line" />
              {!compact && <p className="hidden md:block px-3 pb-1 text-[11px] uppercase tracking-wide text-muted">Admin</p>}
              {admin.map(link)}
            </>
          )}
          <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`nav-link group relative hidden md:flex mt-auto cursor-pointer ${compact ? 'md:justify-center md:px-0' : ''}`}>
            {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
            {!compact && <span>{collapsed ? 'Expand (pin open)' : 'Collapse'}</span>}
            {tip('Expand sidebar')}
          </button>
        </nav>
      </aside>
      </div>
      <main className="p-4 md:p-8 pb-24 md:pb-24 min-w-0">{children}</main>
    </div>
  )
}
