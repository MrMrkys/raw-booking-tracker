import { ROLES, ROLE_LABEL } from '@/lib/domain'
import { fetchRefs } from '@/lib/data'
import { fmtDateTime } from '@/lib/format'
import { requirePerm } from '@/lib/session'
import { saveUser } from './actions'

export default async function Users({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { error, saved } = await searchParams
  const { sb, me, perms } = await requirePerm('admin.users')
  const { users } = await fetchRefs(sb)
  const { data: audit } = perms.has('admin.audit') ? await sb.from('audit_events').select('*').order('at', { ascending: false }).limit(30) : { data: null }
  return (
    <div className="max-w-4xl grid gap-6">
      <h1 className="text-xl font-semibold">Users and roles</h1>
      <p className="text-muted">People appear here after their first sign-in with a rawtravel.com account. They see nothing until you give them a role.</p>
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Initials</th><th className="th">Active</th><th className="th" /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="td" colSpan={6}>
                  <form action={saveUser.bind(null, u.id)} className="grid grid-cols-[1fr_1.4fr_1fr_80px_70px_auto] gap-3 items-center">
                    <span>{u.display_name}{u.id === me.id && <span className="text-muted"> (you)</span>}</span>
                    <span className="text-muted break-all">{u.email}</span>
                    <select name="role" defaultValue={u.role ?? ''} aria-label={`Role for ${u.display_name}`} className="input">
                      <option value="">No role</option>
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                    <input name="initials" defaultValue={u.initials ?? ''} maxLength={4} aria-label="Initials" className="input" />
                    <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={u.active} />On</label>
                    <button className="btn">Save</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {audit && (
        <section className="card p-4">
          <h2 className="font-semibold">Recent security events</h2>
          <ul className="mt-2 text-sm grid gap-1">
            {(audit as { id: number; event_type: string; actor_id: string | null; detail: Record<string, unknown>; at: string }[]).map((e) => (
              <li key={e.id}><span className="text-muted">{fmtDateTime(e.at)} · {users.find((u) => u.id === e.actor_id)?.display_name ?? 'System'} · </span>{e.event_type.replace(/_/g, ' ')}
                {e.event_type === 'user_change' && <span className="text-muted"> {String(e.detail.user)}: {String(e.detail.role_from ?? 'none')} → {String(e.detail.role_to ?? 'none')}</span>}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
