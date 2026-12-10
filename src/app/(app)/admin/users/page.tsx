import { HelpLink } from '@/components/HelpLink'
import { ROLES, ROLE_LABEL } from '@/lib/domain'
import { fetchRefs } from '@/lib/data'
import { DESTINATIONS } from '@/lib/destination'
import { fmtDateTime } from '@/lib/format'
import { requirePerm } from '@/lib/session'
import { IconSubmit } from '@/components/IconActions'
import { Modal, ModalCancel } from '@/components/Modal'
import { ActionForm } from '@/components/ActionForm'
import { deleteUser, inviteUser, removeInvite, saveAllUsers } from './actions'

export default async function Users({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; add?: string }> }) {
  const { error, saved, add } = await searchParams
  const { sb, me, perms } = await requirePerm('admin.users')
  const { users } = await fetchRefs(sb)
  const { data: inv } = await sb.from('user_invites').select('email,display_name,role,initials,created_at').order('created_at', { ascending: false })
  const invites = (inv ?? []) as { email: string; display_name: string; role: keyof typeof ROLE_LABEL; initials: string | null; created_at: string }[]
  // US-6 scenario 3: a switched-off person's open bookings are offered for reassignment.
  const off = users.filter((u) => !u.active).map((u) => u.id)
  const held = new Map<string, number>()
  if (off.length && perms.has('admin.reassign')) {
    const { data: open } = await sb.from('bookings').select('sales_agent_id,ops_owner_id').in('status', ['open', 'won']).or(`sales_agent_id.in.(${off.join(',')}),ops_owner_id.in.(${off.join(',')})`)
    for (const b of (open ?? []) as { sales_agent_id: string; ops_owner_id: string | null }[]) {
      for (const id of new Set([b.sales_agent_id, b.ops_owner_id])) if (id && off.includes(id)) held.set(id, (held.get(id) ?? 0) + 1)
    }
  }
  const { data: audit } = perms.has('admin.audit') ? await sb.from('audit_events').select('*').order('at', { ascending: false }).limit(30) : { data: null }
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Users and roles <HelpLink topic="admin" label="Admin" /></h1>
        <span className="flex gap-2">
          <button form="users-all" className="btn">Save all</button>
          <a href="/admin/users?add=1" className="btn btn-primary">Add user</a>
        </span>
      </div>
      <p className="text-muted">Add a person here to give them a role before they first sign in with their rawtravel.com account. Anyone who signs in without being added sees nothing until you give them a role. Teams are the destinations where someone can be given tasks or tagged in notes. A new person has none until you tick one. Change as many roles, initials, teams and Active boxes as you need, then press Save all (or Save changes in the bar at the bottom).</p>
      {add && (
        <Modal title="Add user" closeHref="/admin/users">
          <form action={inviteUser} className="modal-form">
            <div><label className="label" htmlFor="u_name">Name</label><input id="u_name" name="display_name" required maxLength={80} className="input" /></div>
            <div><label className="label" htmlFor="u_email">Email</label><input id="u_email" name="email" type="email" required placeholder="name@rawtravel.com or a Gmail address" className="input" /></div>
            <div><label className="label" htmlFor="u_role">Role</label>
              <select id="u_role" name="role" required defaultValue="" className="input"><option value="" disabled>Choose</option>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
            <div><label className="label" htmlFor="u_init">Initials</label><input id="u_init" name="initials" maxLength={4} className="input" /></div>
            <div className="modal-actions"><span className="hint">They sign in with Google using this email. Any address outside rawtravel.com can sign in only because you add it here.</span><ModalCancel /><button className="btn btn-primary">Add user</button></div>
          </form>
        </Modal>
      )}
      <ActionForm id="users-all" action={saveAllUsers} bar className="contents">{null}</ActionForm>
      <div className="card overflow-x-auto">
        <table className="stack-table w-full">
          <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Initials</th><th className="th">Teams</th><th className="th">Active</th><th className="th text-right">Actions</th></tr></thead>
          <tbody>
            {users.map((u) => {
              const f = 'users-all'
              return (
                <tr key={u.id}>
                  <td className="td stack-full font-medium">{u.display_name}{u.id === me.id && <span className="text-muted"> (you)</span>}
                    {held.get(u.id) ? <><br /><a href={`/admin/reassign?field=sales_agent_id&from=${u.id}&scope=current`} className="text-xs underline text-accent">Switched off with {held.get(u.id)} open booking{held.get(u.id) === 1 ? '' : 's'}: reassign</a></> : null}</td>
                  <td className="td stack-full text-muted break-all">{u.email}</td>
                  <td className="td min-w-44">
                    <select form={f} name={`role_${u.id}`} defaultValue={u.role ?? ''} aria-label={`Role for ${u.display_name}`} className="input">
                      <option value="">No role</option>
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  </td>
                  <td className="td"><input form={f} name={`initials_${u.id}`} defaultValue={u.initials ?? ''} maxLength={4} aria-label={`Initials for ${u.display_name}`} className="input !w-20" /></td>
                  <td className="td stack-full">
                    <span role="group" aria-label={`Teams for ${u.display_name}`} className="flex flex-wrap gap-x-3 gap-y-1">
                      {DESTINATIONS.map((d) => (
                        <label key={d.id} className="flex items-center gap-1.5 whitespace-nowrap">
                          <input form={f} type="checkbox" name={`dest_${u.id}`} value={d.id} defaultChecked={u.destinations.includes(d.id)} />{d.name}
                        </label>
                      ))}
                    </span>
                  </td>
                  <td className="td"><label className="flex items-center gap-2"><input form={f} type="checkbox" name={`active_${u.id}`} defaultChecked={u.active} />Active</label></td>
                  <td className="td whitespace-nowrap text-right">
                    <span className="inline-flex gap-1">
                      {u.id !== me.id && (
                        <>
                          <form id={`del-${u.id}`} action={deleteUser.bind(null, u.id)} />
                          <IconSubmit form={`del-${u.id}`} label="Delete user" icon="delete" tone="bad" confirm={`Delete ${u.display_name} (${u.email}) permanently? They will no longer be able to sign in. This cannot be undone. If they only left the team, untick Active and save instead.`} />
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {invites.length > 0 && (
        <section className="card overflow-x-auto" aria-label="Waiting for first sign-in">
          <h2 className="font-semibold px-4 pt-4">Waiting for first sign-in</h2>
          <table className="stack-table w-full mt-2">
            <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Initials</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>{invites.map((i) => (
              <tr key={i.email}><td className="td stack-full font-medium">{i.display_name}</td><td className="td stack-full text-muted break-all">{i.email}</td><td className="td">{ROLE_LABEL[i.role]}</td><td className="td">{i.initials}</td>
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
                {e.event_type === 'sign_in_refused' && <span className="text-muted"> {String(e.detail.email ?? 'unknown account')} ({String(e.detail.reason ?? '').replace(/_/g, ' ')})</span>}
                {e.event_type === 'bulk_reassign' && <span className="text-muted"> {e.detail.count != null ? `${String(e.detail.count)} bookings` : 'bookings'} to {users.find((u) => u.id === e.detail.to)?.display_name ?? 'someone'}</span>}
                {e.event_type === 'user_change' && <span className="text-muted"> {String(e.detail.user)}: {String(e.detail.role_from ?? 'none')} → {String(e.detail.role_to ?? 'none')}</span>}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
