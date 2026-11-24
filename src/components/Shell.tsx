import { Download, FileUp, LayoutDashboard, ListChecks, ListTodo, Map, Megaphone, MessageSquareWarning, Plus, Users } from 'lucide-react'
import Link from 'next/link'
import { signOut } from '@/app/login/actions'
import { AccountMenu } from '@/components/AccountMenu'

export function Shell({ name, perms, children }: { name: string; perms: Set<string>; children: React.ReactNode }) {
  const nav = 'nav-link'
  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <aside className="glass-bar border-b md:border-b-0 md:border-r p-3 md:min-h-screen md:sticky md:top-0 md:self-start">
        <Link href="/bookings" className="block px-3 py-2 font-semibold tracking-tight">RAW Travel <span className="text-muted font-normal">Bookings</span></Link>
        <nav aria-label="Main" className="mt-2 flex md:block gap-1 overflow-x-auto">
          <Link href="/dashboard" className={nav}><LayoutDashboard size={16} />Dashboard<span className="chip ml-auto !py-0 text-[11px]">Soon</span></Link>
          <Link href="/bookings" className={nav}><ListChecks size={16} />Bookings</Link>
          <Link href="/bookings/new" className={`${nav} !text-accent font-medium`}><Plus size={16} />New booking</Link>
          <Link href="/complaints" className={nav}><MessageSquareWarning size={16} />Client issues</Link>
          <Link href="/bulletin" className={nav}><Megaphone size={16} />Bulletin</Link>
          <Link href="/tasks" className={nav}><ListTodo size={16} />Tasks</Link>
          {perms.has('admin.users') && <Link href="/admin/users" className={nav}><Users size={16} />Users</Link>}
          {perms.has('admin.routes') && <Link href="/admin/routes" className={nav}><Map size={16} />Routes</Link>}
          {perms.has('admin.import') && <Link href="/admin/import" className={nav}><FileUp size={16} />Import</Link>}
          {perms.has('admin.export') && <a href="/admin/export" className={nav}><Download size={16} />Export CSV</a>}
        </nav>
      </aside>
      <main className="p-4 md:p-8 pb-24 md:pb-24 min-w-0">{children}</main>
      <AccountMenu name={name} signOutAction={signOut} />
    </div>
  )
}
