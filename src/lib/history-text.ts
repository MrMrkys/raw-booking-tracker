import { CHECKLIST, CONTACT_LABEL, DATE_LABEL, ROOM_LABEL, STATUS_LABEL, statusesFor } from './domain'

/** One row of change_history. `source` is missing until migration 0018 runs. */
export type HistRow = { id: number; table_name: string; row_id?: string | null; action: string; field: string | null; old_value: string | null; new_value: string | null; changed_by: string | null; changed_at: string; source?: string | null }

const FIELD: Record<string, string> = {
  ...DATE_LABEL, trip_start_date: 'Trip start date', trip_end_date: 'Trip end date', date_booked: 'Date booked',
  route_id: 'Route', vt_ref: 'VT reference', extra_vt_refs: 'Other VT references', trip_code: 'Trip code', insightly_url: 'Insightly link', insightly_id: 'Insightly number',
  opportunity_name: 'Opportunity name', trip_description: 'Trip description', pax_count: 'Passenger count', status: 'Status', sales_agent_id: 'Sales agent',
  ops_owner_id: 'Ops owner', travel_agent_name: 'Travel agent', special_requests: 'Special requests', client_expectations: 'Client expectations',
  may_contact: 'Contact permission', cs_followup: 'CS follow-up', same_hotels_as: 'Same hotels as', price_pp: 'Sale price per person', discount_pp: 'Discount per person',
  net_price_pp: 'Net price per person', margin_before_dis: 'Margin before discount', margin_after_dis: 'Margin after discount', margin_at_confirmation: 'Margin at confirmation',
  margin_at_booked: 'Margin at booked', needs_review: 'Needs review', date_entered_in_group: 'Date entered in group trip', group_trip_id: 'Group trip',
  first_name: 'first name', surname: 'surname', room_type: 'room', dietary_medical: 'dietary and medical', bike_height: 'bike height', is_lead: 'lead passenger',
  note: 'note',
}
/** A field's name in words ("traveller.dietary_medical" -> "Traveller: dietary and medical"). */
export function fieldLabel(k: string): string {
  if (k.startsWith('traveller.') || k.startsWith('lead.')) return `Traveller: ${fieldLabel(k.slice(k.indexOf('.') + 1)).toLowerCase()}`
  const l = FIELD[k] ?? k.replaceAll('_', ' ')
  return l.charAt(0).toUpperCase() + l.slice(1)
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const short = (s: string, n = 80) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const json = (s: string | null) => { try { return s ? (JSON.parse(s) as Record<string, unknown>) : {} } catch { return {} } }

/** A stored value in words: dates as "3 Mar 2027", people and routes by name, codes by their label. */
export function valueText(field: string, v: string | null, names: (id: string) => string | undefined): string {
  if (v == null || v === '' || v === '[]' || v === '{}') return 'blank'
  if (/^\d{4}-\d{2}-\d{2}/.test(v) && /date|_sent|_paid|_mailed|_booked|requested|leaving|full/.test(field)) {
    const [y, m, d] = v.slice(0, 10).split('-').map(Number)
    return `${d} ${MONTHS[m - 1]} ${y}`
  }
  if (field === 'status') return STATUS_LABEL[v as keyof typeof STATUS_LABEL] ?? v
  if (field === 'may_contact') return CONTACT_LABEL[v as keyof typeof CONTACT_LABEL] ?? v
  if (field === 'room_type') return ROOM_LABEL[v as keyof typeof ROOM_LABEL] ?? v
  if (v === 'true') return 'yes'
  if (v === 'false') return 'no'
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/.test(v)) return names(v) ?? 'someone no longer listed'
  if (/^-?\d+(\.\d+)?$/.test(v)) return v
  return `“${short(v)}”`
}

/** A change in a plain sentence, for the History tab (spec 005 FR-014). */
export function historyText(h: HistRow, names: (id: string) => string | undefined): string {
  const act = h.action.toLowerCase()
  if (h.table_name === 'bookings') {
    if (act === 'insert') return 'Created the booking'
    if (act === 'delete') return 'Deleted the booking'
    const f = h.field ?? ''
    return `Changed ${FIELD[f] ?? f.replaceAll('_', ' ')} from ${valueText(f, h.old_value, names)} to ${valueText(f, h.new_value, names)}`
  }
  if (h.table_name === 'travellers') {
    const r = json(act === 'delete' ? h.old_value : h.new_value)
    const who = `${r.first_name ?? ''} ${r.surname ?? ''}`.trim()
    if (act === 'insert') return `Added traveller ${who || ''}`.trim()
    if (act === 'delete') return `Removed traveller ${who || ''}`.trim()
    const f = h.field ?? ''
    if (f === 'is_lead') return h.new_value === 'true' ? 'Made a traveller the lead passenger' : 'Moved the lead passenger to another traveller'
    if (f === 'position') return 'Changed the order of travellers'
    return `Changed a traveller's ${FIELD[f] ?? f.replaceAll('_', ' ')} from ${valueText(f, h.old_value, names)} to ${valueText(f, h.new_value, names)}`
  }
  if (h.table_name === 'checklist_items') return checklistText(h)
  if (h.table_name === 'notes') return act === 'insert' ? 'Added a note' : act === 'delete' ? 'Removed a note' : 'Changed a note'
  if (h.table_name === 'log_entries') return act === 'insert' ? 'Added a log entry' : act === 'delete' ? 'Removed a log entry' : 'Changed a log entry'
  if (h.table_name === 'addons') {
    const r = json(act === 'delete' ? h.old_value : h.new_value)
    if (act === 'insert') return `Requested add-on ${r.name ? `“${r.name}”` : ''}`.trim()
    if (act === 'delete') return 'Removed an add-on'
    if (h.field === 'state') return `Add-on ${h.new_value === 'confirmed' ? 'confirmed' : `set to ${h.new_value}`}`
    return 'Changed an add-on'
  }
  return `${h.table_name.replaceAll('_', ' ')} ${act}${h.field ? `: ${h.field}` : ''}`
}

/** Checklist rows are logged with row id "booking/item". */
function checklistText(h: HistRow): string {
  const key = String(h.row_id ?? '').split('/')[1] ?? ''
  const c = CHECKLIST.find((x) => x.key === key)
  const label = c?.label ?? 'A checklist item'
  if (h.field === 'status') {
    const opts = statusesFor(c?.kind ?? 'task')
    return `${label}: ${opts[h.old_value ?? ''] ?? h.old_value ?? 'blank'} to ${opts[h.new_value ?? ''] ?? h.new_value ?? 'blank'}`
  }
  if (h.field === 'note') return `${label}: note changed to ${valueText('note', h.new_value, () => undefined)}`
  return `${label} updated`
}
