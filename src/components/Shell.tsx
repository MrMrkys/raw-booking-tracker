import { Download, FileUp, ListChecks, Map, Plus, Users } from 'lucide-react'
import Link from 'next/link'
import { signOut } from '@/app/login/actions'
import { VIEWS } from '@/lib/domain'

export function Shell({ name, perms, children }: { name: string; perms: Set<string>; children: React.ReactNode }) {
  const nav = 'flex items-center gap-2 px-3 py-1.5 rounded-md text-muted hover:text-ink hover:bg-bg'
  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <aside className="border-b md:border-b-0 md:border-r border-line bg-surface p-3 md:min-h-screen md:sticky md:top-0 md:self-start">
        <Link href="/bookings" className="block px-3 py-2 font-semibold">RAW Travel <span className="text-muted font-normal">Bookings</span></Link>
        <nav aria-label="Main" className="mt-2 flex md:block gap-1 overflow-x-auto">
          <Link href="/bookings/new" className={`${nav} !text-accent font-medium`}><Plus size={16} />New booking</Link>
          {VIEWS.map((v) => <Link key={v.key} href={`/bookings?view=${v.key}`} className={nav}><ListChecks size={16} />{v.label}</Link>)}
          {perms.has('admin.users') && <Link href="/admin/users" className={nav}><Users size={16} />Users</Link>}
          {perms.has('admin.routes') && <Link href="/admin/routes" className={nav}><Map size={16} />Routes</Link>}
          {perms.has('admin.import') && <Link href="/admin/import" className={nav}><FileUp size={16} />Import</Link>}
          {perms.has('admin.export') && <a href="/admin/export" className={nav}><Download size={16} />Export CSV</a>}
        </nav>
        <div className="hidden md:block mt-6 px-3 text-xs text-muted">
          <p>{name}</p>
          <form action={signOut}><button className="underline hover:text-ink mt-1">Sign out</button></form>
        </div>
      </aside>
      <main className="p-4 md:p-6 min-w-0">{children}</main>
    </div>
  )
}
