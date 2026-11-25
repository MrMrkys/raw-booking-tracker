import { ROLES, ROLE_LABEL } from '@/lib/domain'
import { fetchRefs } from '@/lib/data'
import { fmtDateTime } from '@/lib/format'
import { requirePerm } from '@/lib/session'
import { IconSubmit } from '@/components/IconActions'
import { Modal, ModalCancel } from '@/components/Modal'
import { inviteUser, removeInvite, saveUser } from './actions'

export default async function Users({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; add?: string }> }) {
  const { error, saved, add } = await searchParams
  const { sb, me, perms } = await requirePerm('admin.users')
  const { users } = await fetchRefs(sb)
  const { data: inv } = await sb.from('user_invites').select('email,display_name,role,initials,created_at').order('created_at', { ascending: false })
  const invites = (inv ?? []) as { email: string; display_name: string; role: keyof typeof ROLE_LABEL; initials: string | null; created_at: string }[]
  const { data: audit } = perms.has('admin.audit') ? await sb.from('audit_events').select('*').order('at', { ascending: false }).limit(30) : { data: null }
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Users and roles</h1>
        <a href="/admin/users?add=1" className="btn btn-primary">Add user</a>
      </div>
      <p className="text-muted">Add a person here to give them a role before they first sign in with their rawtravel.com account. Anyone who signs in without being added sees nothing until you give them a role.</p>
      {add && (
        <Modal title="Add user" closeHref="/admin/users">
          <form action={inviteUser} className="modal-form">
            <div><label className="label" htmlFor="u_name">Name</label><input id="u_name" name="display_name" required maxLength={80} className="input" /></div>
            <div><label className="label" htmlFor="u_email">Email</label><input id="u_email" name="email" type="email" required placeholder="name@rawtravel.com" className="input" /></div>
            <div><label className="label" htmlFor="u_role">Role</label>
              <select id="u_role" name="role" required defaultValue="" className="input"><option value="" disabled>Choose</option>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
            <div><label className="label" htmlFor="u_init">Initials</label><input id="u_init" name="initials" maxLength={4} className="input" /></div>
            <div className="modal-actions"><span className="hint">They sign in with Google using this email.</span><ModalCancel /><button className="btn btn-primary">Add user</button></div>
          </form>
        </Modal>
      )}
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
      {invites.length > 0 && (
        <section className="card overflow-x-auto" aria-label="Waiting for first sign-in">
          <h2 className="font-semibold px-4 pt-4">Waiting for first sign-in</h2>
          <table className="w-full mt-2">
            <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Initials</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>{invites.map((i) => (
              <tr key={i.email}><td className="td">{i.display_name}</td><td className="td text-muted break-all">{i.email}</td><td className="td">{ROLE_LABEL[i.role]}</td><td className="td">{i.initials}</td>
                <td className="td text-right"><form action={removeInvite.bind(null, i.email)}><IconSubmit label="Remove invitation" icon="delete" tone="bad" confirm={`Remove ${i.display_name}? They will not get a role when they sign in.`} /></form></td></tr>
            ))}</tbody>
          </table>
        </section>
      )}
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
