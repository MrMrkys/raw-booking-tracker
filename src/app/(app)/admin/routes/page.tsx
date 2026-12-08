import { fetchRefs } from '@/lib/data'
import { DESTINATIONS } from '@/lib/destination'
import { requirePerm } from '@/lib/session'
import { addRoute, saveRoute } from './actions'

export default async function Routes({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { error, saved } = await searchParams
  const { sb } = await requirePerm('admin.routes')
  const { routes } = await fetchRefs(sb)
  return (
    <div className="max-w-3xl grid gap-6">
      <h1 className="text-xl font-semibold">Routes</h1>
      <p className="text-muted">The trip-code prefix lets Insightly pick the route automatically (for example ESC for Camino Francés), and the route's destination decides where the booking shows. To bring in a new trip code, add a route with its prefix (several can be comma separated, the longest match wins) and choose its destination. Routes are switched off, not deleted, so old bookings keep theirs.</p>
      <div className="card p-4 grid gap-3">
        {routes.map((r) => (
          <form key={r.id} action={saveRoute.bind(null, r.id)} className="grid grid-cols-[1fr_140px_150px_70px_auto] gap-3 items-center">
            <input name="name" defaultValue={r.name} aria-label="Route name" className="input" />
            <input name="code_prefix" defaultValue={r.code_prefix ?? ''} aria-label="Trip-code prefixes, comma separated" placeholder="Prefixes, e.g. ESC, ESI" className="input" />
            <DestinationSelect value={r.destination} />
            <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={r.active} />On</label>
            <button className="btn">Save</button>
          </form>
        ))}
        <form action={addRoute} className="grid grid-cols-[1fr_140px_150px_auto] gap-3 pt-3 border-t border-line">
          <input name="name" required aria-label="New route name" placeholder="New route" className="input" />
          <input name="code_prefix" aria-label="Trip-code prefixes, comma separated" placeholder="Prefixes, e.g. ESC, ESI" className="input" />
          <DestinationSelect value="" />
          <button className="btn btn-primary">Add route</button>
        </form>
      </div>
    </div>
  )
}

function DestinationSelect({ value }: { value: string }) {
  return (
    <select name="destination" required defaultValue={value} aria-label="Destination" className="input">
      <option value="" disabled>Destination</option>
      {DESTINATIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
    </select>
  )
}
