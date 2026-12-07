import { signOut, signOutIdle } from '@/app/login/actions'
import { AccountMenu } from '@/components/AccountMenu'
import { AppFrame, type NavItem } from '@/components/AppFrame'
import { IdleGuard } from '@/components/IdleGuard'
import { IDLE_MS, MAX_MS } from '@/lib/session-timeout'

export function Shell({ name, perms, collapsed, signedAt, children }: { name: string; perms: Set<string>; collapsed: boolean; signedAt: number | null; children: React.ReactNode }) {
  const items: NavItem[] = [
    { href: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
    { href: '/bookings', label: 'Bookings', icon: 'bookings' },
    { href: '/complaints', label: 'Client issues', icon: 'issues' },
    { href: '/bulletin', label: 'Bulletin', icon: 'bulletin' },
    { href: '/tasks', label: 'Tasks', icon: 'tasks' },
    { href: '/help', label: 'Help', icon: 'help' },
    // Temporary while the Insightly sync is checked (owner, 29 Nov 2026): every staff member can open it.
    ...(perms.has('bookings.read') ? [{ href: '/admin/insightly', label: 'Insightly activity', icon: 'insightly', admin: true } as NavItem] : []),
    // Temporary (owner, 7 Dec 2026): the old-sheet bookings checked against Insightly.
    ...(perms.has('admin.settings') ? [{ href: '/admin/insightly/crosscheck', label: 'Insightly cross-check', icon: 'insightly', admin: true } as NavItem] : []),
    ...(perms.has('admin.users') ? [{ href: '/admin/users', label: 'Users', icon: 'users', admin: true } as NavItem] : []),
    ...(perms.has('admin.reassign') ? [{ href: '/admin/reassign', label: 'Reassign', icon: 'reassign', admin: true } as NavItem] : []),
    ...(perms.has('admin.routes') ? [{ href: '/admin/routes', label: 'Routes', icon: 'routes', admin: true } as NavItem] : []),
    ...(perms.has('admin.settings') ? [{ href: '/admin/settings', label: 'Settings', icon: 'settings', admin: true } as NavItem] : []),
    ...(perms.has('admin.export') ? [{ href: '/admin/backups', label: 'Backups', icon: 'backups', admin: true } as NavItem] : []),
    ...(perms.has('admin.export') ? [{ href: '/admin/export', label: 'Export CSV', icon: 'export', admin: true, download: true } as NavItem] : []),
  ]
  return (
    <>
      <AppFrame items={items} initialCollapsed={collapsed}>{children}</AppFrame>
      <AccountMenu name={name} signOutAction={signOut} />
      <IdleGuard idleMs={IDLE_MS} maxMs={MAX_MS} signedAt={signedAt} expire={signOutIdle} />
    </>
  )
}
