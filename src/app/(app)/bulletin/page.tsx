import { fmtDate } from '@/lib/format'
import { BULLETIN_KIND, manilaToday, ROUTE_LABELS } from '@/lib/issues'
import { requirePerm } from '@/lib/session'
import { createPost, deletePost, updatePost } from './actions'

type Post = { id: string; start_date: string; end_date: string; place: string; message: string; route_label: string; kind: keyof typeof BULLETIN_KIND }
const chipFor = (k: Post['kind']) => (k === 'blackout' || k === 'avoid' ? 'chip-bad' : k === 'book_early' ? 'chip-warn' : '')
const range = (p: Post) => (p.start_date === p.end_date ? fmtDate(p.start_date) : `${fmtDate(p.start_date)} to ${fmtDate(p.end_date)}`)

function Fields({ p }: { p?: Post }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      <div><label className="label">Start date</label><input name="start_date" type="date" required defaultValue={p?.start_date} className="input" /></div>
      <div><label className="label">End date (blank = one day)</label><input name="end_date" type="date" defaultValue={p && p.end_date !== p.start_date ? p.end_date : ''} className="input" /></div>
      <div><label className="label">Type</label><select name="kind" defaultValue={p?.kind ?? 'info'} className="input">{Object.entries(BULLETIN_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div><label className="label">Destination</label><input name="place" required defaultValue={p?.place} className="input" /></div>
      <div><label className="label">Route</label><input name="route_label" list="routes" defaultValue={p?.route_label ?? 'All Camino routes'} className="input" /></div>
      <div className="col-span-2 md:col-span-3"><label className="label">Update</label><textarea name="message" required rows={2} maxLength={2000} defaultValue={p?.message} className="input" /></div>
    </div>
  )
}

export default async function Bulletin({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; past?: string; kind?: string }> }) {
  const { error, saved, past, kind } = await searchParams
  const { sb, perms } = await requirePerm('bookings.read')
  const canWrite = perms.has('bookings.write')
  const { data } = await sb.from('bulletin_posts').select('id,start_date,end_date,place,message,route_label,kind').order('start_date')
  const today = manilaToday()
  let all = (data ?? []) as Post[]
  if (kind && kind in BULLETIN_KIND) all = all.filter((p) => p.kind === kind)
  const current = all.filter((p) => p.end_date >= today)
  const old = all.filter((p) => p.end_date < today).reverse()
  const list = (rows: Post[]) => (
    <ul className="grid gap-2">
      {rows.map((p) => (
        <li key={p.id} className="card p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{range(p)}</span>
            <span className={`chip ${chipFor(p.kind)}`}>{BULLETIN_KIND[p.kind]}</span>
            <span className="chip">{p.route_label}</span>
          </div>
          <p className="mt-1"><span className="font-medium">{p.place}:</span> {p.message}</p>
          {canWrite && (
            <details className="mt-2"><summary className="cursor-pointer text-xs text-muted">Edit or remove</summary>
              <form action={updatePost.bind(null, p.id)} className="mt-2 grid gap-3"><Fields p={p} /><div><button className="btn btn-primary">Save</button></div></form>
              <form action={deletePost.bind(null, p.id)} className="mt-2"><button className="btn btn-danger">Remove this update</button></form>
            </details>
          )}
        </li>
      ))}
      {!rows.length && <li className="text-muted">Nothing here.</li>}
    </ul>
  )
  return (
    <div className="max-w-4xl grid gap-4">
      <h1 className="text-xl font-semibold">Destination bulletin</h1>
      <datalist id="routes">{ROUTE_LABELS.map((r) => <option key={r} value={r} />)}</datalist>
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}
      {canWrite && (
        <details className="card p-4"><summary className="cursor-pointer font-medium">Post an update</summary>
          <form action={createPost} className="mt-3 grid gap-3"><Fields /><div><button className="btn btn-primary">Post</button></div></form>
        </details>
      )}
      <nav aria-label="Filter by type" className="flex flex-wrap gap-2">
        <a href="/bulletin" className={`chip ${!kind ? 'chip-warn' : ''}`}>All</a>
        {Object.entries(BULLETIN_KIND).map(([k, v]) => <a key={k} href={`/bulletin?kind=${k}`} className={`chip ${kind === k ? 'chip-warn' : ''}`}>{v}</a>)}
      </nav>
      <section aria-labelledby="up"><h2 id="up" className="font-semibold mb-2">Current and upcoming</h2>{list(current)}</section>
      <section aria-labelledby="past">
        <details open={!!past}><summary id="past" className="cursor-pointer font-semibold mb-2">Past ({old.length})</summary>{list(old)}</details>
      </section>
    </div>
  )
}
