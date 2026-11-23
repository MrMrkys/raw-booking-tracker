'use client'
import { useActionState } from 'react'
import { commitImport, previewImport, type Preview } from '@/app/(app)/admin/import/actions'

type Opt = { id: string; name: string }

export function ImportForm({ routes, users, year }: { routes: Opt[]; users: Opt[]; year: number }) {
  const [p, action, pending] = useActionState(previewImport, {} as Preview)
  const c = { valid: 0, warning: 0, error: 0, dup: 0 }
  p.rows?.forEach((r) => { c[r.status]++; if (r.duplicate) c.dup++ })
  return (
    <div className="grid gap-6">
      <form action={action} className="card p-4 grid md:grid-cols-2 gap-4">
        <div className="md:col-span-2"><label className="label" htmlFor="file">Spreadsheet (.xlsx or .csv, all booking tabs are read)</label><input id="file" name="file" type="file" accept=".xlsx,.csv" required className="input" /></div>
        <div><label className="label" htmlFor="route_id">Route for rows without a matching trip-code prefix</label>
          <select id="route_id" name="route_id" className="input"><option value="">None (rows without a route are skipped)</option>{routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        <div><label className="label" htmlFor="sales_agent_id">Sales agent who owns this file</label>
          <select id="sales_agent_id" name="sales_agent_id" required defaultValue="" className="input"><option value="" disabled>Choose</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
        <div><label className="label" htmlFor="default_year">Year for dates typed without one</label><input id="default_year" name="default_year" type="number" defaultValue={year} className="input" /></div>
        <div className="flex items-end"><button className="btn btn-primary" disabled={pending}>{pending ? 'Reading file' : 'Preview import'}</button></div>
      </form>

      {p.error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{p.error}</p>}

      {p.rows && (
        <section className="card p-4 grid gap-4" aria-label="Preview">
          <h2 className="font-semibold">Preview: {p.fileName}</h2>
          <p>{p.rows.length} bookings found: <b>{c.valid}</b> clean, <b>{c.warning}</b> with warnings, <b>{c.error}</b> with errors (will be skipped), <b>{c.dup}</b> already in the tracker or repeated in the file.</p>
          <ul className="text-sm text-muted">{p.tabs?.map((t) => <li key={t.sheet}>{t.sheet}: {t.rows} bookings, {t.skipped} rows skipped (notes or panel text)</li>)}</ul>
          <details><summary className="cursor-pointer">How columns were read</summary>
            <ul className="mt-2 text-sm grid md:grid-cols-2 gap-x-6">{p.mapping?.map((m) => <li key={m.header}><span className="text-muted">{m.header}</span> → {m.target.startsWith('legacy:') ? 'kept as imported value' : m.target}</li>)}</ul></details>
          <div className="overflow-x-auto max-h-96 border border-line rounded-md">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface"><tr><th className="th">Tab / row</th><th className="th">VT ref</th><th className="th">Client</th><th className="th">Start</th><th className="th">Result</th></tr></thead>
              <tbody>{p.rows.map((r, i) => (
                <tr key={i}>
                  <td className="td whitespace-nowrap">{r.tab} / {r.rows[0]}</td>
                  <td className="td font-mono text-xs">{String(r.booking.vt_ref ?? '')}</td>
                  <td className="td">{r.travellers[0]?.first_name} {r.travellers[0]?.surname}{r.travellers.length > 1 && ` +${r.travellers.length - 1}`}</td>
                  <td className="td">{String(r.booking.trip_start_date ?? '')}</td>
                  <td className="td">
                    <span className={`chip ${r.status === 'error' ? 'chip-bad' : r.status === 'warning' ? 'chip-warn' : 'chip-ok'}`}>{r.status}</span>
                    {r.duplicate && <span className="chip ml-1">duplicate</span>}
                    {[...r.errors, ...r.warnings].map((m, j) => <p key={j} className="text-xs text-muted">{m}</p>)}
                  </td>
                </tr>))}</tbody>
            </table>
          </div>
          <form action={commitImport} className="flex flex-wrap items-end gap-4">
            <input type="hidden" name="payload" value={JSON.stringify(p.rows)} />
            <input type="hidden" name="file_name" value={p.fileName} />
            <input type="hidden" name="sales_agent_id" value={p.salesAgentId} />
            <div><label className="label" htmlFor="duplicates">Bookings already in the tracker</label>
              <select id="duplicates" name="duplicates" className="input"><option value="skip">Skip them</option><option value="update">Update them from the file (cannot be undone)</option></select></div>
            <button className="btn btn-primary" disabled={c.valid + c.warning === 0}>Import {c.valid + c.warning - c.dup > 0 ? c.valid + c.warning - c.dup : ''} bookings</button>
          </form>
        </section>
      )}
    </div>
  )
}
