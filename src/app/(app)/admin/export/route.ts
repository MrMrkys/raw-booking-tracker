import { fetchBookings, fetchRefs } from '@/lib/data'
import { STATUS_LABEL } from '@/lib/domain'
import { requirePerm } from '@/lib/session'

const esc = (v: unknown) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET() {
  const { sb } = await requirePerm('admin.export')
  const [rows, { routes, users }] = await Promise.all([fetchBookings(sb), fetchRefs(sb)])
  const head = ['VT reference', 'Other VT refs', 'Route', 'Trip code', 'Trip start', 'Status', 'Lead traveller', 'Travellers', 'Sales agent', 'Ops owner', 'Date booked',
    'Welcome letter', 'Deposit paid', 'Paid in full', 'Pack mailed', 'App and PDF sent', 'Price pp', 'Discount pp', 'Net price pp', 'Margin before dis', 'Margin after dis', 'Margin at confirmation']
  const lines = [head.map(esc).join(',')]
  for (const b of rows) {
    const lead = b.travellers.find((t) => t.is_lead) ?? b.travellers[0]
    lines.push([b.vt_ref, b.extra_vt_refs.join(' '), routes.find((r) => r.id === b.route_id)?.name, b.trip_code, b.trip_start_date, STATUS_LABEL[b.status] ?? b.status,
      lead ? `${lead.first_name} ${lead.surname}` : '', b.travellers.map((t) => `${t.first_name} ${t.surname}`).join('; '),
      users.find((u) => u.id === b.sales_agent_id)?.display_name, users.find((u) => u.id === b.ops_owner_id)?.display_name, b.date_booked,
      b.welcome_letter_sent, b.deposit_paid, b.paid_in_full, b.pack_mailed, b.app_pdf_sent, b.price_pp, b.discount_pp, b.net_price_pp,
      b.margin_before_dis, b.margin_after_dis, b.margin_at_confirmation].map(esc).join(','))
  }
  await sb.rpc('log_event', { p_type: 'export', p_detail: { rows: rows.length } }) // FR-101
  return new Response('﻿' + lines.join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="bookings-${new Date().toISOString().slice(0, 10)}.csv"` },
  })
}
