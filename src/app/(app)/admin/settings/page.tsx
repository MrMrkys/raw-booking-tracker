import { fetchAddonOptions, fetchLeads } from '@/lib/data'
import { LEAD_ITEMS } from '@/lib/domain'
import { requirePerm } from '@/lib/session'
import { addAddonOption, saveAddonOption, saveLeadTimes } from './actions'

export default async function Settings() {
  const { sb } = await requirePerm('admin.settings')
  const [leads, options] = await Promise.all([fetchLeads(sb), fetchAddonOptions(sb)])
  return (
    <div className="max-w-3xl grid gap-6">
      <h1 className="text-xl font-semibold">Settings</h1>

      <section className="card p-4 grid gap-3" aria-labelledby="lead-h">
        <div>
          <h2 id="lead-h" className="font-semibold">Needs attention lead times</h2>
          <p className="text-muted text-sm">How many days before the trip starts a missing item starts to count as due. 0 means it is always due. Leave a box empty to use the default.</p>
        </div>
        <form action={saveLeadTimes} className="grid gap-2">
          {LEAD_ITEMS.map((it) => (
            <div key={it.key} className="grid grid-cols-[1fr_110px_120px] gap-3 items-center">
              <label htmlFor={`lead_${it.key}`}>{it.label}</label>
              <input id={`lead_${it.key}`} name={`lead_${it.key}`} type="number" min={0} max={365} step={1} inputMode="numeric"
                defaultValue={leads[it.key] ?? it.lead} className="input" />
              <span className="text-muted text-xs">days (default {it.lead})</span>
            </div>
          ))}
          <div><button className="btn btn-primary">Save lead times</button></div>
        </form>
      </section>

      <section className="card p-4 grid gap-3" aria-labelledby="addon-h">
        <div>
          <h2 id="addon-h" className="font-semibold">Add-on list</h2>
          <p className="text-muted text-sm">Staff pick add-ons from this list on a booking. Switch an add-on off instead of deleting it, so bookings that have it keep its name.</p>
        </div>
        {options.map((o) => (
          <form key={o.id} action={saveAddonOption.bind(null, o.id)} className="grid grid-cols-[1fr_70px_auto] gap-3 items-center">
            <input name="name" defaultValue={o.name} aria-label="Add-on name" className="input" />
            <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={o.active} />On</label>
            <button className="btn">Save</button>
          </form>
        ))}
        {!options.length && <p className="text-muted text-sm">The list is empty, so staff type add-on names freely.</p>}
        <form action={addAddonOption} className="grid grid-cols-[1fr_auto] gap-3 pt-3 border-t border-line">
          <input name="name" required aria-label="New add-on name" placeholder="New add-on" className="input" />
          <button className="btn btn-primary">Add add-on</button>
        </form>
      </section>
    </div>
  )
}
