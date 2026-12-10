'use client'
import { BrandLogo } from '@/components/LegalPage'
import { ArrowRightLeft, CircleHelp, DatabaseBackup, Download, Headset, LayoutDashboard, ListChecks, ListTodo, Map, Megaphone, MessageSquareWarning, MoreHorizontal, PanelLeftClose, PanelLeftOpen, RefreshCw, Settings, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

const ICONS = { dashboard: LayoutDashboard, bookings: ListChecks, issues: MessageSquareWarning, bulletin: Megaphone, tasks: ListTodo, cs: Headset, users: Users, reassign: ArrowRightLeft, routes: Map, settings: Settings, export: Download, backups: DatabaseBackup, help: CircleHelp, insightly: RefreshCw }
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; download?: boolean; admin?: boolean }

/**
 * App chrome: a collapsible sidebar and the page area. Expanded shows icon + title; collapsed (desktop) shows the icon only,
 * with the title in a tooltip on hover or keyboard focus. The choice is kept in a cookie so the server renders it without a flash.
 * On phones the pages sit in a bar fixed to the bottom of the screen, where a thumb reaches: the first three pages and a More
 * menu that opens upward with the rest, so no page is hidden off-screen. The top of the screen carries just the logo.
 */
export function AppFrame({ items, initialCollapsed, children }: { items: NavItem[]; initialCollapsed: boolean; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const [hover, setHover] = useState(false)
  const [more, setMore] = useState(false)
  const compact = collapsed && !hover
  const path = usePathname()
  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try { document.cookie = `nav=${next ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}` } catch {}
  }
  const current = (href: string) => (href === '/dashboard' ? path === href : path === href || path.startsWith(href + '/'))
  const main = items.filter((i) => !i.admin), admin = items.filter((i) => i.admin)
  const PHONE_BAR = 3
  // Phones: the bar is four equal tabs (icon over a short label), so every item fits without sideways scrolling.
  const PHONE_TAB = 'max-md:flex-1 max-md:flex-col max-md:justify-center max-md:gap-0.5 max-md:px-1 max-md:py-1.5 max-md:text-xs max-md:rounded-[var(--radius-md)]'
  const overflow = [...main.slice(PHONE_BAR), ...admin]
  const inMore = overflow.find((i) => current(i.href))
  useEffect(() => { setMore(false) }, [path])

  const lbl = `transition-opacity ${compact ? 'md:opacity-0' : ''}`
  const link = (i: NavItem, n = 0) => {
    const Icon = ICONS[i.icon]
    const cls = `nav-link group relative ${i.admin || n >= PHONE_BAR ? 'max-md:hidden' : PHONE_TAB}`
    const body = <><Icon size={18} aria-hidden className="shrink-0" /><span className={lbl}>{i.label}</span></>
    return i.download
      ? <a key={i.href} href={i.href} className={cls}>{body}</a>
      : <Link key={i.href} href={i.href} aria-current={current(i.href) ? 'page' : undefined} className={cls}>{body}</Link>
  }

  return (
    <>
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] btn btn-primary">Skip to content</a>
    <div className={`min-h-screen md:grid transition-[grid-template-columns] ${collapsed ? 'md:grid-cols-[68px_1fr]' : 'md:grid-cols-[232px_1fr]'}`}>
      <div className="md:relative md:z-30" onMouseEnter={() => collapsed && setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => collapsed && setHover(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHover(false) }}>
      <aside className={`glass-bar max-md:backdrop-filter-none border-b md:border-b-0 md:border-r p-3 max-md:py-2 md:fixed md:inset-y-0 md:left-0 md:flex md:flex-col md:overflow-hidden md:transition-[width] ${compact ? 'md:w-[68px]' : 'md:w-[232px]'} ${collapsed && hover ? 'md:shadow-[var(--shadow-md)]' : ''}`}>
        <Link href="/dashboard" className="group relative flex items-center gap-2.5 rounded-[var(--radius-md)] px-1.5 py-2 font-semibold tracking-tight whitespace-nowrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" width={28} height={28} className={`size-7 shrink-0 rounded-md hidden ${compact ? 'md:block' : ''}`} />
          {/* The product name sits under the logo: side by side it would not fit the 232px sidebar. */}
          <span className={`${lbl} flex flex-col items-start gap-1`}><span className={compact ? 'md:hidden' : ''}><BrandLogo className="!h-6 block" /></span><span className="text-xs text-muted font-medium leading-none">Booking Platform</span></span>
        </Link>
        <nav aria-label="Main" className="md:mt-2 flex md:flex-col gap-1 md:flex-1 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:border-t max-md:border-[var(--bar-border)] max-md:bg-[var(--bar)] max-md:backdrop-blur-lg max-md:px-2 max-md:pt-1.5 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {main.map((i, n) => link(i, n))}
          {admin.length > 0 && (
            <>
              <div aria-hidden className="hidden md:block mt-3 mb-1 border-t border-line" />
              <p className={`hidden md:block px-3 pb-1 text-[11px] uppercase tracking-wide text-muted ${lbl}`}>Admin</p>
              {admin.map((i) => link(i))}
            </>
          )}
          {overflow.length > 0 && (
            <button type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-controls="more-nav"
              aria-current={inMore ? 'page' : undefined} className={`nav-link md:hidden cursor-pointer ${PHONE_TAB}`}>
              <MoreHorizontal size={18} aria-hidden className="shrink-0" />{inMore ? inMore.label : 'More'}
            </button>
          )}
          <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="nav-link group relative hidden md:flex mt-auto cursor-pointer">
            {collapsed ? <PanelLeftOpen size={18} aria-hidden className="shrink-0" /> : <PanelLeftClose size={18} aria-hidden className="shrink-0" />}
            <span className={lbl}>{collapsed ? 'Expand (pin open)' : 'Collapse'}</span>
            
          </button>
        </nav>
        {more && (
          <nav id="more-nav" aria-label="More pages" className="md:hidden card raised card-strong fixed inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-2 gap-1 p-2">
            {overflow.map((i) => {
              const Icon = ICONS[i.icon]
              const body = <><Icon size={18} aria-hidden className="shrink-0" />{i.label}</>
              return i.download
                ? <a key={i.href} href={i.href} className="nav-link">{body}</a>
                : <Link key={i.href} href={i.href} aria-current={current(i.href) ? 'page' : undefined} className="nav-link">{body}</Link>
            })}
          </nav>
        )}
      </aside>
      </div>
      <main id="main" tabIndex={-1} className="p-4 md:p-8 pb-24 md:pb-24 min-w-0 outline-none">{children}</main>
    </div>
    </>
  )
}
