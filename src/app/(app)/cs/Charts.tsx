import type { Chart, Tone } from '@/lib/cs-report'

const COLOR: Record<Tone, string> = { accent: 'var(--chart-1)', gold: 'var(--chart-2)', mid: 'var(--chart-3)', warn: 'var(--chart-warn)', dim: 'var(--chart-dim)', quiet: 'var(--chart-quiet)' }
const ROWS = 10 // bars shown before "more"
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
const num = (n: number) => n.toLocaleString('en-AU')
/** The next round number up, for the top of the scale. */
const top = (n: number) => { const p = 10 ** Math.floor(Math.log10(n || 1)); return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((m) => m >= n) ?? n }

export function ChartCard({ chart: c }: { chart: Chart }) {
  const tip = (r: Chart['rows'][number]) => `${r.label}: ${c.series.length > 1 ? c.series.map((s, i) => `${s.name} ${num(r.values[i])}`).join(', ') : num(r.values[0])}`
  const max = Math.max(0, ...c.rows.map((r) => sum(r.values)))
  const scale = c.time ? top(max) : max
  const step = Math.ceil(c.rows.length / 8)
  const bar = (r: Chart['rows'][number]) => (
    <li key={r.label} title={tip(r)} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-3">
      <span className="truncate">{r.label}</span>
      <span aria-hidden className="flex h-3.5 gap-[2px]">
        {r.values.map((v, i) => v > 0 && <span key={i} className="h-full last:rounded-r-[4px]" style={{ width: `${(v / (scale || 1)) * 100}%`, minWidth: 2, background: COLOR[c.series[i].tone] }} />)}
      </span>
      <span className="min-w-16 text-right tabular-nums">{num(sum(r.values))}{r.note && <span className="ml-2 text-xs text-muted">{r.note}</span>}</span>
    </li>
  )
  return (
    <section aria-label={c.title} className="tile grid content-start gap-4 min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="tile-title">{c.title}</h3>
        {c.series.length > 1 && max > 0 && <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{c.series.filter((_, i) => c.rows.some((r) => r.values[i])).map((s) => <li key={s.name} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: COLOR[s.tone] }} />{s.name}</li>)}</ul>}
      </header>
      {!max ? <p className="text-sm text-muted">Nothing in these dates.</p> : c.time ? (
        <div aria-hidden className="grid gap-1">
          <div className="relative h-44 border-b border-line-strong">
            <span className="absolute inset-x-0 top-0 border-t border-dashed border-line" /><span className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
            <span className="absolute -top-0.5 left-0 text-xs text-muted tabular-nums">{num(scale)}</span>
            <div className="relative flex h-full items-end gap-[2px] pl-9">
              {c.rows.map((r) => (
                <span key={r.label} title={tip(r)} className="flex h-full min-w-0 flex-1 flex-col-reverse items-center gap-[2px] hover:bg-[var(--hover)]">
                  {r.values.map((v, i) => v > 0 && <span key={i} className="w-full max-w-7 last:rounded-t-[4px]" style={{ height: `${(v / scale) * 100}%`, background: COLOR[c.series[i].tone] }} />)}
                </span>
              ))}
            </div>
          </div>
          <div className="flex pl-9 text-xs text-muted">{c.rows.map((r, i) => <span key={r.label} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">{i % step === 0 && r.label}</span>)}</div>
        </div>
      ) : (
        <>
          <ul className="grid gap-2 text-sm">{c.rows.slice(0, ROWS).map(bar)}</ul>
          {c.rows.length > ROWS && <details className="text-sm"><summary className="cursor-pointer text-muted">{c.rows.length - ROWS} more</summary><ul className="mt-2 grid gap-2">{c.rows.slice(ROWS).map(bar)}</ul></details>}
        </>
      )}
      {max > 0 && (c.time || c.series.length > 1) && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Show the numbers</summary>
          <div className="mt-2 max-h-72 overflow-auto">
            <table className="w-full tabular-nums"><thead><tr><th scope="col" className="th"><span className="sr-only">{c.title}</span></th>{c.series.map((s) => <th key={s.name} scope="col" className="th text-right">{s.name}</th>)}</tr></thead>
              <tbody>{c.rows.map((r) => <tr key={r.label}><th scope="row" className="td text-left font-normal">{r.label}</th>{r.values.map((v, i) => <td key={i} className="td text-right">{num(v)}</td>)}</tr>)}</tbody></table>
          </div>
        </details>
      )}
    </section>
  )
}
