import { ImportForm } from '@/components/ImportForm'
import { fetchRefs } from '@/lib/data'
import { fmtDateTime } from '@/lib/format'
import { requirePerm } from '@/lib/session'
import { undoImport } from './actions'

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { error, saved } = await searchParams
  const { sb } = await requirePerm('admin.import')
  const { routes, users } = await fetchRefs(sb)
  const { data: batches } = await sb.from('import_batches').select('id,file_name,created_at,status,counts').order('created_at', { ascending: false }).limit(20)
  return (
    <div className="max-w-5xl grid gap-6">
      <h1 className="text-xl font-semibold">Import from a spreadsheet</h1>
      <p className="text-muted">Upload an agent&apos;s booking sheet. You see a preview first and nothing is saved until you confirm. Anything that has no field yet is kept with the booking.</p>
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}
      <ImportForm routes={routes.filter((r) => r.active)} users={users.filter((u) => u.active && u.role).map((u) => ({ id: u.id, name: u.display_name }))} year={new Date().getFullYear() + 1} />
      <section className="card p-4">
        <h2 className="font-semibold">Past imports</h2>
        <ul className="mt-2 grid gap-2">
          {(batches ?? []).map((b: { id: string; file_name: string; created_at: string; status: string; counts: { created?: number } }) => (
            <li key={b.id} className="flex items-center gap-3">
              <span>{b.file_name}</span><span className="text-muted">{fmtDateTime(b.created_at)} · {b.counts.created ?? 0} created</span>
              {b.status === 'undone' ? <span className="chip">Undone</span> : <form action={undoImport.bind(null, b.id)}><button className="btn btn-danger !min-h-7 !px-2">Undo</button></form>}
            </li>
          ))}
          {!batches?.length && <li className="text-muted">None yet.</li>}
        </ul>
      </section>
    </div>
  )
}
