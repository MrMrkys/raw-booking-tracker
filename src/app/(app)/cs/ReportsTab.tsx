import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { FilterDateRange, FilterSelect } from '@/components/ListToolbar'
import { period, readFilters } from '@/lib/cs'
import { logReport, sendReport, triageReport, workReport, type By, type LogRow, type SendRow, type TriageRow, type WorkRow } from '@/lib/cs-report'
import { fmtDate } from '@/lib/format'
import { ChartCard } from './Charts'
import { asOptions, csHref, LoadError, merge, Pills, type Sp } from './parts'

const REPORTS = [['log', 'Notifications', 2, 3], ['triage', 'Triage', 2, 3], ['sends', 'Welcome & Thank you', 1, 2], ['work', 'Productivity', 2, null]] as const // key, label, where its person and route are in a row
const PERIODS = [['month', 'This month'], ['last', 'Last month'], ['all', 'All time']] as const

export async function ReportsTab({ sb, sp, today }: { sb: SupabaseClient; sp: Sp; today: string }) {
  const [key, , personAt, routeAt] = REPORTS.find(([k]) => k === sp.report) ?? REPORTS[0]
  const f = readFilters(sp, { period: PERIODS.map(([k]) => k), from: 'day', to: 'day', person: 'text', ...(routeAt === null ? {} : { route: 'text' } as const) })
  const custom = !!(f.from || f.to)
  const p = f.period ?? 'month'
  const range = custom ? { from: f.from ?? null, to: f.to ?? null } : period(p, today) ?? { from: null, to: null }
  const res = await Promise.all((key === 'sends' ? ['welcome', 'thanks'] : [key]).map((r) => sb.rpc('cs_report', { p_report: r, p_from: range.from, p_to: range.to })))
  const all = res.flatMap((r) => (r.data ?? []) as (string | null)[][])
  const values = (at: number) => merge(all.flatMap((r) => (r[at] ? [r[at] as string] : [])))
  const rows = all.filter((r) => (!f.person || r[personAt] === f.person) && (!f.route || routeAt === null || r[routeAt] === f.route)) as unknown[]
  const days = all.map((r) => r[0]).filter(Boolean).sort() as string[]
  const span = days.length ? (Date.parse(days.at(-1)!) - Date.parse(days[0])) / 864e5 : 0
  const by: By = span <= 45 ? 'day' : span <= 200 ? 'week' : 'month'
  const report = key === 'log' ? logReport(rows as LogRow[], by) : key === 'triage' ? triageReport(rows as TriageRow[], by, today) : key === 'sends' ? sendReport(rows as SendRow[], by, today) : workReport(rows as WorkRow[], by)
  const href = (x: Sp) => csHref({ tab: 'reports', report: key, ...f, ...x })

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Pills label="Report" items={REPORTS.map(([k, text]) => ({ text, href: csHref({ tab: 'reports', report: k, period: f.period, from: f.from, to: f.to }), on: k === key }))} />
        <Pills label="Dates" items={PERIODS.map(([k, text]) => ({ text, href: href({ period: k, from: undefined, to: undefined }), on: !custom && p === k }))} />
      </div>
      <form action="/cs" className="card p-4 grid grid-cols-2 items-end gap-x-5 gap-y-4 md:grid-cols-4 lg:grid-cols-6">
        <input type="hidden" name="tab" value="reports" /><input type="hidden" name="report" value={key} />
        {f.period && <input type="hidden" name="period" value={f.period} />}
        <FilterSelect name="person" label={key === 'triage' ? 'Assigned to' : 'Person'} value={f.person} options={asOptions(merge(values(personAt), f.person ? [f.person] : []))} />
        {routeAt !== null && <FilterSelect name="route" label="Route" value={f.route} options={asOptions(merge(values(routeAt), f.route ? [f.route] : []))} />}
        <FilterDateRange label="Dates" from={f.from} to={f.to} className="col-span-2" />
        <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href={csHref({ tab: 'reports', report: key })} className="btn">Clear</Link></div>
      </form>
      {res.some((r) => r.error) ? <LoadError what="this report" /> : (
        <>
          <p className="text-sm text-muted">{range.from || range.to ? `${range.from ? fmtDate(range.from) : 'The start'} to ${range.to ? fmtDate(range.to) : 'today'}` : 'All time'}</p>
          <dl className="card grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
            {report.numbers.map((n) => (
              <div key={n.label} className="grid min-w-0 content-start gap-0.5 p-4">
                <dt className="text-sm text-muted">{n.label}</dt>
                <dd className={`break-words font-semibold tabular-nums ${n.value.length > 8 ? 'text-base' : 'text-2xl'}`}>{n.value}</dd>
                {n.sub && <dd className="text-xs text-muted">{n.sub}</dd>}
              </div>
            ))}
          </dl>
          {rows.length ? <div className="grid items-start gap-[var(--gap-bento)] xl:grid-cols-2">{report.charts.map((c, i) => <div key={c.title} className={`grid min-w-0 ${i === 0 ? 'xl:col-span-2' : ''}`}><ChartCard chart={c} /></div>)}</div>
          : <p className="card p-8 text-center text-muted">Nothing in these dates.</p>}
        </>
      )}
    </>
  )
}
