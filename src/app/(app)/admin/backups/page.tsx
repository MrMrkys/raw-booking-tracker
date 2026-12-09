import { BACKUP_KEEP_DAYS } from '@/lib/backup'
import { listBackups } from '@/lib/backup-run'
import { fmtDateTime } from '@/lib/format'
import { requirePerm } from '@/lib/session'
import { backupNow } from './actions'

const kb = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export default async function Backups() {
  const { sb } = await requirePerm('admin.export')
  let files: { name: string; bytes: number }[] = []
  let problem: string | null = null
  try { files = await listBackups() } catch (e) { problem = e instanceof Error ? e.message : 'Backups are not available' }
  const { data: last } = await sb.from('audit_events').select('at,detail').eq('event_type', 'backup').order('at', { ascending: false }).limit(1).maybeSingle()
  return (
    <div className="max-w-3xl grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Backups</h1>
        <form action={backupNow}><button className="btn btn-primary" disabled={!!problem} aria-describedby={problem ? "backup-problem" : undefined}>Back up now</button></form>
      </div>
      <p className="text-muted">A copy of all app data is saved every night at about 3 AM Sydney time and kept for {BACKUP_KEEP_DAYS} days. {last ? `Last backup: ${fmtDateTime(last.at)}.` : 'No backup has run yet.'}</p>
      {problem && <p id="backup-problem" role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">{problem}. Backups cannot run until this is fixed.{/service key/.test(problem) && ' In Vercel, set the server key (SUPABASE_SERVICE_ROLE_KEY) for Production, then redeploy.'}</p>}
      <section className="card overflow-x-auto" aria-label="Saved backups">
        <table className="w-full">
          <thead><tr><th className="th">Date (UTC)</th><th className="th">Size</th><th className="th text-right">Download</th></tr></thead>
          <tbody>
            {files.map((f) => (
              <tr key={f.name}>
                <td className="td whitespace-nowrap tabular-nums">{f.name.slice(0, 10)}</td>
                <td className="td text-muted whitespace-nowrap">{f.bytes ? kb(f.bytes) : ''}</td>
                <td className="td text-right sm:whitespace-nowrap">
                  <a href={`/admin/backups/file?name=${f.name}`} className="underline text-accent">Data (.json.gz)</a>
                  <span className="text-muted"> · </span>
                  <a href={`/admin/backups/file?name=${f.name}&as=sql`} className="underline text-accent">Restore SQL</a>
                </td>
              </tr>
            ))}
            {!files.length && <tr><td className="td empty" colSpan={3}>No backups saved yet. Use Back up now to make the first one.</td></tr>}
          </tbody>
        </table>
      </section>
      <section className="card p-4 grid gap-2 text-sm">
        <h2 className="font-semibold">How to restore</h2>
        <ol className="list-decimal pl-5 grid gap-1">
          <li>Download the <b>Restore SQL</b> for the day you want to go back to.</li>
          <li>Open Supabase, then SQL Editor, paste the file and run it. It replaces <b>all</b> app data with that day&apos;s copy in one step; if anything fails, nothing changes.</li>
          <li>Changes made after that backup are lost, so take a fresh backup first if you may need them.</li>
        </ol>
        <p className="text-muted">Sign-in accounts are kept by Supabase and are not part of this copy.</p>
      </section>
    </div>
  )
}
