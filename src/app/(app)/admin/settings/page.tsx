import { fetchAddonOptions, fetchLeads } from '@/lib/data'
import { CHECKLIST, LEAD_ITEMS } from '@/lib/domain'
import { fmtDateTime } from '@/lib/format'
import { requirePerm } from '@/lib/session'
import { addAddonOption, saveAddonOption, saveLeadTimes } from './actions'

const isChecklist = (key: string) => CHECKLIST.some((c) => c.key === key)
const LEAD_GROUPS = [
  { title: 'Checklist', items: LEAD_ITEMS.filter((it) => isChecklist(it.key)) },
  { title: 'Booking dates', items: LEAD_ITEMS.filter((it) => !isChecklist(it.key)) },
]

export default async function Settings() {
  const { sb } = await requirePerm('admin.settings')
  const [leads, options, sync] = await Promise.all([fetchLeads(sb), fetchAddonOptions(sb), sb.from('insightly_sync_state').select('last_swept_at,last_result').maybeSingle()])
  const sweep = sync.data as { last_swept_at: string | null; last_result: Record<string, unknown> } | null
  const r = sweep?.last_result ?? {}
  const num = (k: string) => Number(r[k] ?? 0)
  return (
    <div className="max-w-3xl grid gap-6">
      <h1 className="text-xl font-semibold">Settings</h1>

      <section className="card p-4 grid gap-2" aria-labelledby="sync-h">
        <h2 id="sync-h" className="font-semibold">Insightly catch-up</h2>
        <p className="text-muted text-sm">Once a day the app checks Insightly for changes the webhook missed, such as contact edits. It only reads from Insightly.</p>
        {!sweep ? <p className="text-sm">Not set up yet.</p>
          : !r.at ? <p className="text-sm">Has not run yet.</p>
          : r.failed ? <p className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">Last run {fmtDateTime(String(r.at))} failed: {String(r.failed)}</p>
          : <p className="text-sm">Last run {fmtDateTime(String(r.at))}: {num('checked')} opportunities and {num('contacts')} contacts changed, {num('created')} bookings created, {num('updated')} updated{num('would_update') ? `, ${num('would_update')} would update (updates are in dry-run)` : ''}{num('failed') ? `, ${num('failed')} failed` : ''}{num('left') ? `. ${num('left')} left for the next run` : ''}.</p>}
      </section>

      <section className="card p-4 grid gap-3" aria-labelledby="lead-h">
        <div>
          <h2 id="lead-h" className="font-semibold">Needs attention lead times</h2>
          <p className="text-muted text-sm">How many days before the trip starts a missing item starts to count as due. 0 means it is always due. Leave a box empty to use the default.</p>
        </div>
        <form action={saveLeadTimes} className="grid gap-5">
          {LEAD_GROUPS.map((g) => (
            <fieldset key={g.title} className="grid">
              <legend className="text-xs font-semibold text-muted pb-1">{g.title}</legend>
              <ul className="divide-y divide-line border-y border-line max-w-lg">
                {g.items.map((it) => {
                  const days = leads[it.key] ?? it.lead
                  const changed = days !== it.lead
                  return (
                    <li key={it.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2 px-2 transition-colors hover:bg-accent-soft/50 focus-within:bg-accent-soft">
                      <label htmlFor={`lead_${it.key}`} className="grid leading-snug">
                        <span className="font-medium">{it.label}</span>
                        <span id={`lead_${it.key}_hint`} className={`text-xs ${changed ? 'text-accent font-medium' : 'text-muted'}`}>
                          {changed ? `Changed from the default of ${it.lead}` : 'Default'}
                        </span>
                      </label>
                      <span className="flex items-center gap-2">
                        <input id={`lead_${it.key}`} name={`lead_${it.key}`} type="number" min={0} max={365} step={1} inputMode="numeric"
                          aria-describedby={`lead_${it.key}_hint`} defaultValue={days} className="input !w-20 text-right tabular-nums" />
                        <span className="text-muted text-sm w-8">days</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </fieldset>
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
