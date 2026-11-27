import { matchRoute } from './routes'

export type Flat = Record<string, unknown>
export type Contact = { first_name: string; last_name: string } | null
type Route = { id: string; name: string; code_prefix: string | null; active?: boolean }
type Agent = { id: string; email: string; role: string | null; active: boolean }

const API = () => (process.env.INSIGHTLY_API_URL || 'https://api.na1.insightly.com/v3.1').replace(/\/$/, '')
export const crmUrl = () => (process.env.INSIGHTLY_CRM_URL || 'https://crm.na1.insightly.com').replace(/\/$/, '')

async function get(path: string): Promise<unknown> {
  const key = process.env.INSIGHTLY_API_KEY
  if (!key) throw new Error('INSIGHTLY_API_KEY is not set')
  const res = await fetch(`${API()}${path}`, { headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`, Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`Insightly ${res.status} on ${path.split('?')[0]}`)
  return res.json()
}

/** The REST API returns custom fields as a list; the rest of this file works on one flat object. */
export function flattenOpportunity(raw: Record<string, unknown>): Flat {
  const out: Flat = { ...raw }
  for (const f of (raw.CUSTOMFIELDS as { FIELD_NAME?: string; FIELD_VALUE?: unknown }[] | undefined) ?? []) {
    if (f.FIELD_NAME) out[f.FIELD_NAME] = f.FIELD_VALUE
  }
  return out
}

export async function fetchOpportunity(id: number): Promise<{ flat: Flat; contact: Contact; ownerEmail: string | null }> {
  const flat = flattenOpportunity((await get(`/Opportunities/${id}`)) as Record<string, unknown>)
  let contact: Contact = null
  try {
    const raw = (await get(`/Opportunities/${id}/Links`)) as Record<string, unknown>[] | { LINKS?: Record<string, unknown>[] }
    const links = Array.isArray(raw) ? raw : raw.LINKS ?? []
    const l = links.find((x) => x.CONTACT_ID || String(x.LINK_OBJECT_NAME ?? '').toLowerCase() === 'contact')
    const cid = l && (l.CONTACT_ID ?? l.LINK_OBJECT_ID)
    if (cid) {
      const c = (await get(`/Contacts/${cid}`)) as Record<string, unknown>
      contact = { first_name: String(c.FIRST_NAME ?? '').trim(), last_name: String(c.LAST_NAME ?? '').trim() }
    }
  } catch { /* the lead name falls back to the opportunity title */ }
  let ownerEmail: string | null = null
  const owner = flat.OWNER_USER_ID ?? flat.RESPONSIBLE_USER_ID
  if (owner) {
    try { ownerEmail = String(((await get(`/Users/${owner}`)) as Record<string, unknown>).EMAIL_ADDRESS ?? '').toLowerCase() || null } catch { /* flagged in the note */ }
  }
  return { flat, contact, ownerEmail }
}

const text = (v: unknown) => { const s = v == null ? '' : String(v).trim(); return s || null }
const day = (v: unknown) => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v ?? '')); return m ? m[1] : null }
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/[$,\s]/g, '')); return v != null && String(v).trim() !== '' && Number.isFinite(n) ? n : null }

export type Mapped =
  | { skip: string }
  | { booking: Record<string, unknown>; traveller: Record<string, unknown>; note: string }

/** Open opportunities created longer ago than this are skipped (owner decision 27 Nov 2026), unless the walk is in
 *  ALWAYS_ACCEPT_FROM_YEAR or later. WON opportunities always come in: they are paid bookings, whatever their age. */
export const MAX_OPPORTUNITY_AGE_DAYS = 30
/** Owner rule 27 Nov 2026: "as long as the walk is 2027 we need to add it", whatever the opportunity's age. */
export const ALWAYS_ACCEPT_FROM_YEAR = 2027

/** Pure mapping from an Insightly Opportunity to our booking. Anything uncertain goes into `checks`, shown in the note. */
export function mapOpportunity(f: Flat, contact: Contact, ownerEmail: string | null, routes: Route[], users: Agent[], now = new Date()): Mapped {
  const id = num(f.OPPORTUNITY_ID ?? f.RECORD_ID)
  if (!id) return { skip: 'No opportunity number' }
  // FR-I11: the booking status is the Insightly Current State. A new booking is never made for a closed opportunity.
  const state = String(f.OPPORTUNITY_STATE ?? 'OPEN').trim().toLowerCase()
  if (state !== 'open' && state !== 'won') return { skip: `Opportunity is ${state.toUpperCase()}` }
  // The workflow fires on every edit, so an edit to an old enquiry would otherwise create a booking for it.
  const created = Date.parse(String(f.DATE_CREATED_UTC ?? ''))
  const walkYear = Number((day(f.OPPORTUNITY_FIELD_3) ?? '0').slice(0, 4))
  if (state === 'open' && walkYear < ALWAYS_ACCEPT_FROM_YEAR && Number.isFinite(created) && now.getTime() - created > MAX_OPPORTUNITY_AGE_DAYS * 86_400_000) {
    return { skip: `Open opportunity was created more than ${MAX_OPPORTUNITY_AGE_DAYS} days ago and the walk is before ${ALWAYS_ACCEPT_FROM_YEAR}` }
  }
  // The trip-code field is filled by the website; hand-made opportunities only carry it as the first part of the name ("ESC1FL / 2027.03.30 / ...").
  const prefix = text(f.OPPORTUNITY_FIELD_23) ?? text(String(f.OPPORTUNITY_NAME ?? '').split(' / ')[0])
  const route = matchRoute(prefix, routes.filter((r) => r.active !== false))
  if (!route) return { skip: `No route is set up for trip code "${prefix ?? 'blank'}"` }
  const start = day(f.OPPORTUNITY_FIELD_3)
  if (!start) return { skip: 'No trip start date on the opportunity' }

  const checks: string[] = []
  if (state === 'won') checks.push('Insightly says WON; enter the deposit date')
  const parts = String(f.OPPORTUNITY_NAME ?? '').split(' / ').map((s) => s.trim())
  const description = parts.length >= 5 ? parts[3] : text(f.OPPORTUNITY_NAME)

  let first = contact?.first_name ?? ''
  let last = contact?.last_name ?? ''
  if (!first && !last) {
    const lead = (parts[2] ?? '').replace(/\[.*$/, '').trim()
    const i = lead.lastIndexOf(' ')
    first = i > 0 ? lead.slice(0, i) : lead
    last = i > 0 ? lead.slice(i + 1) : ''
    checks.push('lead name taken from the opportunity title (no linked contact found)')
  }
  if (!first) first = 'Unknown'
  if (!last) last = 'Unknown'

  const pax = num(f.PAX_Count__c)
  const bid = num(f.BID_AMOUNT)
  if (!pax || pax > 1) checks.push(`price per person is Insightly's bid amount ${bid ?? 'blank'} divided by ${pax ?? 1} traveller(s); confirm it`)
  const per = (n: number | null) => (n == null ? null : Math.round((n / (pax && pax > 0 ? pax : 1)) * 100) / 100)

  const wanted = ownerEmail ? users.find((u) => u.active && u.role && u.email.toLowerCase() === ownerEmail) : undefined
  const agent = wanted ?? users.find((u) => u.active && u.role === 'admin')
  if (!agent) return { skip: 'No active user to own the booking' }
  if (!wanted) checks.push(`Insightly owner ${ownerEmail ?? '(unknown)'} is not an app user; assigned to ${agent.email}`)

  const room = String(f.Room_Type__c ?? '').toLowerCase()
  const roomType = /single|solo/.test(room) ? 'single' : /double|twin/.test(room) ? 'double_twin' : null
  const group = [text(f.OPPORTUNITY_DETAILS), text(f.OPPORTUNITY_FIELD_14)].filter(Boolean)
  const vt = text(f.VT_reference__c) ?? text(f.VT_reference___c)

  const booking = {
    vt_ref: vt, route_id: route.id,
    status: state, trip_code: `${prefix}_${start.replace(/-/g, '.')}`, trip_description: description, trip_start_date: start,
    sales_agent_id: agent.id, travel_agent_name: text(f.OPPORTUNITY_FIELD_15),
    special_requests: text(f.Special_Requests__c), client_expectations: text(f.Customer_Expectations__c),
    date_booked: day(f.OPPORTUNITY_FIELD_25) ?? day(f.DATE_CREATED_UTC),
    price_pp: per(bid), discount_pp: per(num(f.DiscountAmount__c)), pax_count: pax && pax >= 1 && pax <= 99 ? Math.round(pax) : null,
    insightly_id: id, insightly_url: `${(process.env.INSIGHTLY_CRM_URL || 'https://crm.na1.insightly.com').replace(/\/$/, '')}/details/Opportunity/${id}`,
    source: 'insightly', needs_review: true,
  }
  const traveller = { first_name: first, surname: last, is_lead: true, position: 0, room_type: roomType, bike_height: text(f.OPPORTUNITY_FIELD_33) }
  const note = [
    `Created automatically from Insightly opportunity ${id}.`,
    group.length ? `Group / travelling with (from Insightly): ${group.join('; ')}.` : null,
    'Only the lead traveller comes across. Add the other travellers here.',
    checks.length ? `Please check: ${checks.join('; ')}.` : null,
  ].filter(Boolean).join(' ')
  return { booking, traveller, note }
}
