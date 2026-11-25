import { Modal } from '@/components/Modal'
import Link from 'next/link'
import { IconLink, IconSubmit } from '@/components/IconActions'
import { DestinationBar, DestinationComingSoon } from '@/components/DestinationBar'
import { FilterGrid, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { requireDestination } from '@/lib/destination'
import { fmtDate } from '@/lib/format'
import { BULLETIN_KIND, manilaToday, ROUTE_LABELS } from '@/lib/issues'
import { requirePerm } from '@/lib/session'
import { addLine, createBulletin, deleteBulletin, deleteLine, renameBulletin, updateLine } from './actions'

type Line = { id: string; bulletin_id: string; start_date: string; end_date: string; place: string; message: string; route_label: string; kind: keyof typeof BULLETIN_KIND }
type Bulletin = { id: string; title: string }
const chipFor = (k: Line['kind']) => (k === 'blackout' || k === 'avoid' ? 'chip-bad' : k === 'book_early' ? 'chip-warn' : '')
const range = (l: Line) => (l.start_date === l.end_date ? fmtDate(l.start_date) : `${fmtDate(l.start_date)} to ${fmtDate(l.end_date)}`)

function LineFields({ l }: { l?: Line }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
      <div><label className="label">Start date</label><input name="start_date" type="date" required defaultValue={l?.start_date} className="input" /></div>
      <div><label className="label">End date (blank = one day)</label><input name="end_date" type="date" defaultValue={l && l.end_date !== l.start_date ? l.end_date : ''} className="input" /></div>
      <div><label className="label">Type</label><select name="kind" defaultValue={l?.kind ?? 'info'} className="input">{Object.entries(BULLETIN_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="md:col-span-1"><label className="label">Town / location</label><input name="place" required defaultValue={l?.place} className="input" /></div>
      <div className="col-span-2"><label className="label">Route</label><input name="route_label" list="routes" defaultValue={l?.route_label ?? 'All Camino routes'} className="input" /></div>
      <div className="col-span-2 md:col-span-6"><label className="label">Update</label><textarea name="message" required rows={2} maxLength={2000} defaultValue={l?.message} className="input" /></div>
    </div>
  )
}

export default async function BulletinPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; kind?: string; hidepast?: string; new?: string; q?: string; add?: string; rename?: string; editline?: string }> }) {
  const { error, saved, kind, hidepast, new: isNew, q = '', add, rename, editline } = await searchParams
  const { sb, perms } = await requirePerm('bookings.read')
  const canWrite = perms.has('bookings.write')
  const dest = await requireDestination('/bulletin')
  if (dest !== 'camino') return <div className="grid gap-4"><h1 className="text-xl font-semibold">Destination bulletin</h1><DestinationBar path="/bulletin" dest={dest} /><DestinationComingSoon dest={dest} what="The bulletin" /></div>
  const [{ data: bs }, { data: ls }] = await Promise.all([
    sb.from('bulletins').select('id,title').eq('destination', dest).order('created_at'),
    sb.from('bulletin_lines').select('id,bulletin_id,start_date,end_date,place,message,route_label,kind').order('start_date').order('end_date'),
  ])
  const bulletins = (bs ?? []) as Bulletin[]
  const today = manilaToday()
  const editingLine = editline ? ((ls ?? []) as Line[]).find((l) => l.id === editline) : undefined
  const needle = q.trim().toLowerCase()
  const filterCount = (kind && kind in BULLETIN_KIND ? 1 : 0) + (hidepast ? 1 : 0)

  return (
    <div className="grid gap-4">
      <ListToolbar title="Destination bulletin" action="/bulletin" q={q} searchLabel="Search bulletin lines" placeholder="Search location, update or route" activeFilters={filterCount}
        newButton={canWrite ? <NewButton href="/bulletin?new=1" label="New bulletin" /> : undefined}>
        <FilterGrid>
          <FilterSelect name="kind" label="Type" value={kind} options={Object.entries(BULLETIN_KIND)} />
          <FilterSelect name="hidepast" label="Past lines" value={hidepast} blank="Show" options={[['1', 'Hide']]} />
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href="/bulletin" className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>
      <DestinationBar path="/bulletin" dest={dest} />
      {canWrite && isNew && (
        <section aria-label="New bulletin" className="card card-strong p-4">
          <h2 className="font-semibold">New bulletin</h2>
          <form action={createBulletin} className="mt-3 flex flex-wrap items-end gap-2">
            <div className="grow max-w-md"><label className="label" htmlFor="new-title">Title</label><input id="new-title" name="title" required maxLength={200} placeholder="e.g. Camino Reminders 2028" className="input" /></div>
            <button className="btn btn-primary">Create</button><Link href="/bulletin" className="btn">Cancel</Link>
          </form>
        </section>
      )}
      <datalist id="routes">{ROUTE_LABELS.map((r) => <option key={r} value={r} />)}</datalist>
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}


      {bulletins.map((b) => {
        let lines = ((ls ?? []) as Line[]).filter((l) => l.bulletin_id === b.id)
        const total = lines.length
        if (kind && kind in BULLETIN_KIND) lines = lines.filter((l) => l.kind === kind)
        if (hidepast) lines = lines.filter((l) => l.end_date >= today)
        if (needle) lines = lines.filter((l) => `${l.place} ${l.message} ${l.route_label}`.toLowerCase().includes(needle))
        return (
          <section key={b.id} id={`b-${b.id}`} aria-labelledby={`h-${b.id}`} className="card card-strong p-4 scroll-mt-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id={`h-${b.id}`} className="text-lg font-semibold">{b.title}</h2>
              <span className="chip">{total} {total === 1 ? 'line' : 'lines'}</span>
              {canWrite && (
                <div className="ml-auto flex items-center gap-0.5">
                  <IconLink href={`/bulletin?add=${b.id}#b-${b.id}`} label="Add line" icon="add" tone="ok" />
                  <IconLink href={`/bulletin?rename=${b.id}#b-${b.id}`} label="Rename bulletin" icon="edit" />
                  <form action={deleteBulletin.bind(null, b.id)}><IconSubmit label="Remove bulletin" icon="delete" tone="bad" confirm="Remove this bulletin and all its lines? This cannot be undone." /></form>
                </div>
              )}
            </div>

            {canWrite && rename === b.id && (
              <Modal title="Rename bulletin" closeHref="/bulletin"><form action={renameBulletin.bind(null, b.id)} className="flex flex-wrap gap-2 items-end">
                <div className="grow max-w-md"><label className="label" htmlFor={`rn-${b.id}`}>Title</label><input id={`rn-${b.id}`} name="title" defaultValue={b.title} required className="input" /></div>
                <button className="btn btn-primary">Rename</button><Link href="/bulletin" className="btn">Cancel</Link>
              </form></Modal>
            )}
            {canWrite && add === b.id && (
              <Modal title="Add line" closeHref="/bulletin"><form action={addLine.bind(null, b.id)} className="grid gap-3"><LineFields /><div className="flex gap-2"><button className="btn btn-primary">Add line</button><Link href="/bulletin" className="btn">Cancel</Link></div></form></Modal>
            )}
            {canWrite && editingLine && editingLine.bulletin_id === b.id && (
              <Modal title="Edit line" closeHref="/bulletin"><form action={updateLine.bind(null, editingLine.id, b.id)} className="grid gap-3"><LineFields l={editingLine} /><div className="flex gap-2"><button className="btn btn-primary">Save</button><Link href="/bulletin" className="btn">Cancel</Link></div></form></Modal>
            )}

            <div className="mt-3 overflow-x-auto">
              <table className="stack-table w-full text-sm">
                <thead><tr><th className="th">Dates</th><th className="th">Location</th><th className="th w-full">Update</th><th className="th">Route</th><th className="th">Type</th>{canWrite && <th className="th text-right">Actions</th>}</tr></thead>
                <tbody>
                  {lines.map((l) => {
                    const past = l.end_date < today
                    return (
                      <tr key={l.id} className={`row-hover ${past ? 'opacity-60' : ''}`}>
                        <td className="td stack-full whitespace-nowrap font-medium">{range(l)}{past && <span className="chip ml-2">Past</span>}</td>
                        <td className="td stack-full whitespace-nowrap max-md:text-muted">{l.place}</td>
                        <td className="td stack-full">
                          <p className="break-words">{l.message}</p>
                        </td>
                        <td className="td whitespace-nowrap">{l.route_label}</td>
                        <td className="td"><span className={`chip ${chipFor(l.kind)}`}>{BULLETIN_KIND[l.kind]}</span></td>
                        {canWrite && (
                          <td className="td whitespace-nowrap">
                            <div className="flex items-center justify-end gap-0.5">
                              <IconLink href={`/bulletin?editline=${l.id}#b-${b.id}`} label="Edit line" icon="edit" />
                              <form action={deleteLine.bind(null, l.id, b.id)}><IconSubmit label="Delete line" icon="delete" tone="bad" confirm="Delete this line?" /></form>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                  {!lines.length && <tr><td className="td text-muted" colSpan={canWrite ? 6 : 5}>{total ? 'No lines match the filter.' : 'No lines yet.'}</td></tr>}
                </tbody>
              </table>
            </div>

          </section>
        )
      })}
      {!bulletins.length && <p className="text-muted">No bulletins yet.{canWrite && ' Use New bulletin to start one.'}</p>}
    </div>
  )
}
