import Link from 'next/link'
import type { ClientRow } from '@/lib/client-map'
import { fmtDate } from '@/lib/format'
import { SHORT } from '@/lib/world-map'

/** The bookings behind a map count, each linking to its booking. */
export function ClientTable({ rows, showDestination }: { rows: ClientRow[]; showDestination?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr><th className="th !px-2">Lead client</th>{showDestination && <th className="th !px-2">Destination</th>}<th className="th !px-2">Route</th><th className="th !px-2">Start – End</th><th className="th !px-2 text-right">Clients</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="row-hover">
              <td className="td !px-2"><Link href={`/bookings/${r.id}`} className="font-medium hover:underline">{r.name}</Link></td>
              {showDestination && <td className="td !px-2 whitespace-nowrap">{SHORT[r.destination]}</td>}
              <td className="td !px-2">{r.route}</td>
              <td className="td !px-2 sm:whitespace-nowrap tabular-nums">{fmtDate(r.start)}{r.end ? ` – ${fmtDate(r.end)}` : ''}</td>
              <td className="td !px-2 text-right tabular-nums">{r.clients}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
