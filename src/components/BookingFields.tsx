import { ArrowUpRight } from 'lucide-react'
import { CONTACT_LABEL, MILESTONES, OTHER_DATES } from '@/lib/domain'
import type { Booking, StaffUser } from '@/lib/types'

/**
 * Fields Insightly sent for this booking carry an "Insightly" badge (spec 004 FR-009). For staff who are not admins they
 * are read-only; admins can change them in the app (Insightly is not updated).
 */
export type Owned = { keys: Set<string>; locked: boolean }
const NONE: Owned = { keys: new Set(), locked: false }

type Props = { b?: Partial<Booking>; routes: { id: string; name: string; active?: boolean }[]; users: StaffUser[]; meId: string; owned?: Owned
  /** On a new booking the Ops owner sits with the people; on the booking page it lives in the Ops box. */
  withOps?: boolean }

export function InsightlyBadge() {
  return <span className="badge-insightly" title="Comes from Insightly. Change it in Insightly so both stay the same.">Insightly</span>
}

export function Field({ label, name, children, wide, owned }: { label: React.ReactNode; name: string; children: React.ReactNode; wide?: boolean; owned?: boolean }) {
  return <div className={wide ? 'sm:col-span-2 md:col-span-3 xl:col-span-2' : ''}><label className="label" htmlFor={name}>{label}{owned && <InsightlyBadge />}</label>{children}</div>
}
const lockedBy = (o: Owned, name: string) => o.locked && o.keys.has(name)
const txt = (o: Owned, name: string, v: unknown, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
  <input id={name} name={name} defaultValue={(v as string) ?? ''} className="input" readOnly={lockedBy(o, name)} {...extra} />
// Section headings run the full width so each section starts on its own row.
const H = ({ children }: { children: React.ReactNode }) => <h3 className="col-span-full font-semibold mt-4 first:mt-0 pt-4 first:pt-0 border-t border-line first:border-t-0">{children}</h3>
const GRID = 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-3'

/** A read-only value kept from before (a field that was removed from the form, FR-007 and FR-017). Search still finds it. */
function Kept({ label, value }: { label: string; value: string }) {
  return <div><p className="label">{label}</p><p className="min-h-9 flex items-center text-sm break-words">{value}</p><p className="text-xs text-muted">Kept from before. No longer edited here.</p></div>
}

/** Booking details tab: trip, people, dates, price. */
export function BookingSection({ b = {}, routes, users, meId, owned = NONE, withOps = true }: Props) {
  const staff = users.filter((u) => (u.active && u.role) || u.id === b.sales_agent_id || u.id === b.ops_owner_id) // whoever is already assigned stays in the list, or saving would blank them
  const o = owned
  const f = (name: string) => o.keys.has(name)
  const dates = (list: readonly { key: string; label: string }[]) => list.map((d) => (
    <Field key={d.key} label={d.label} name={d.key} owned={f(d.key)}>{txt(o, d.key, b[d.key as keyof Booking], { type: 'date' })}</Field>
  ))
  const salesLocked = lockedBy(o, 'sales_agent_id')
  return (
    <div className={GRID}>
      <H>Trip</H>
      <Field label="Route" name="route_id">
        <select id="route_id" name="route_id" required defaultValue={b.route_id ?? ''} className="input">
          <option value="" disabled>Choose a route</option>
          {routes.filter((r) => r.active !== false || r.id === b.route_id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </Field>
      <Field label="VT reference" name="vt_ref" owned={f('vt_ref')}>
        {txt(o, 'vt_ref', b.vt_ref, { 'aria-describedby': 'vt_ref-help', className: 'input font-mono' })}
        <p id="vt_ref-help" className="text-xs text-muted mt-1">Leave blank until it exists in Vuetrip.</p>
      </Field>
      <Field label="Trip code" name="trip_code" owned={f('trip_code')}>
        {txt(o, 'trip_code', b.trip_code)}
        {b.insightly_url && <a href={b.insightly_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-0.5 text-xs font-medium text-accent underline underline-offset-2">Open in Insightly<ArrowUpRight size={12} aria-hidden /><span className="sr-only"> (opens a new tab)</span></a>}
      </Field>
      <Field label="Passenger count" name="pax_count" owned={f('pax_count')}>{txt(o, 'pax_count', b.pax_count, { type: 'number', min: 1, max: 99, step: 1, inputMode: 'numeric' })}</Field>
      <Field label="Trip start date" name="trip_start_date" owned={f('trip_start_date')}>{txt(o, 'trip_start_date', b.trip_start_date, { type: 'date', required: true })}</Field>
      <Field label="Trip end date" name="trip_end_date" owned={f('trip_end_date')}>{txt(o, 'trip_end_date', b.trip_end_date, { type: 'date' })}</Field>
      <Field label="Trip description" name="trip_description" wide owned={f('trip_description')}>{txt(o, 'trip_description', b.trip_description)}</Field>
      {b.opportunity_name && <div className="sm:col-span-2"><p className="label">Opportunity name<InsightlyBadge /></p><p className="min-h-9 flex items-center text-sm break-words">{b.opportunity_name}</p></div>}
      {!!b.extra_vt_refs?.length && <Kept label="Other VT references" value={b.extra_vt_refs.join(', ')} />}
      <details className="col-span-full">
        <summary className="cursor-pointer text-sm text-muted">Insightly link {b.insightly_url ? '' : '(not set)'}</summary>
        <div className="mt-2 max-w-2xl"><label className="label" htmlFor="insightly_url">Insightly link (paste the booking&apos;s address from Insightly)</label>
          {txt(NONE, 'insightly_url', b.insightly_url, { type: 'url', placeholder: 'https://crm.na1.insightly.com/details/Opportunity/…', inputMode: 'url' })}</div>
      </details>

      <H>People</H>
      <Field label="Travel agent" name="travel_agent_name" owned={f('travel_agent_name')}>{txt(o, 'travel_agent_name', b.travel_agent_name)}</Field>
      <Field label="Sales agent" name="sales_agent_id" owned={f('sales_agent_id')}>
        {salesLocked && <input type="hidden" name="sales_agent_id" value={b.sales_agent_id ?? ''} />}
        <select id="sales_agent_id" name={salesLocked ? undefined : 'sales_agent_id'} defaultValue={b.id ? b.sales_agent_id ?? '' : meId} disabled={salesLocked} className="input">
          <option value="">Not assigned</option>
          {staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
        </select>
      </Field>
      {withOps && (
        <Field label="Ops owner" name="ops_owner_id">
          <select id="ops_owner_id" name="ops_owner_id" defaultValue={b.ops_owner_id ?? ''} className="input">
            <option value="">Not assigned</option>
            {staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
          </select>
        </Field>
      )}

      <H>Dates</H>
      {dates(MILESTONES)}
      <details className="col-span-full">
        <summary className="cursor-pointer text-sm font-medium">More dates</summary>
        <div className={`${GRID} mt-3`}>
          {dates(OTHER_DATES)}
          <Field label="Date entered in group trip" name="date_entered_in_group">{txt(o, 'date_entered_in_group', b.date_entered_in_group, { type: 'date' })}</Field>
        </div>
      </details>

      <H>Price (AUD)</H>
      <Field label="Sale price per person" name="price_pp" owned={f('price_pp')}>{txt(o, 'price_pp', b.price_pp, { inputMode: 'decimal' })}</Field>
      <Field label="Discount per person" name="discount_pp" owned={f('discount_pp')}>{txt(o, 'discount_pp', b.discount_pp, { inputMode: 'decimal' })}</Field>
      <Field label="Net price per person" name="net">
        <input id="net" disabled value={b.net_price_pp ?? ''} className="input" aria-describedby="net-help" />
        <p id="net-help" className="text-xs text-muted mt-1">Calculated: price minus discount.</p>
      </Field>
      <details className="col-span-full">
        <summary className="cursor-pointer text-sm font-medium">Margins</summary>
        <div className={`${GRID} mt-3`}>
          <Field label="At sell, before discount (%)" name="margin_before_dis">{txt(o, 'margin_before_dis', b.margin_before_dis, { inputMode: 'decimal' })}</Field>
          <Field label="At sell, after discount (%)" name="margin_after_dis">{txt(o, 'margin_after_dis', b.margin_after_dis, { inputMode: 'decimal' })}</Field>
          <Field label="At confirmation (%)" name="margin_at_confirmation">{txt(o, 'margin_at_confirmation', b.margin_at_confirmation, { inputMode: 'decimal' })}</Field>
          <Field label="At booked (%)" name="margin_at_booked">{txt(o, 'margin_at_booked', b.margin_at_booked, { inputMode: 'decimal' })}</Field>
        </div>
      </details>
    </div>
  )
}

/** Special requests tab. On a new booking it also asks the CS questions; on the booking page those live in the CS box. */
export function RequestsSection({ b = {}, owned = NONE, withCs = true }: { b?: Partial<Booking>; owned?: Owned; withCs?: boolean }) {
  const area = (name: 'special_requests' | 'client_expectations', label: string) => (
    <Field label={label} name={name} wide owned={owned.keys.has(name)}>
      <textarea id={name} name={name} defaultValue={b[name] ?? ''} rows={4} className="input" readOnly={lockedBy(owned, name)} />
    </Field>
  )
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
      {area('special_requests', 'Special requests')}
      {area('client_expectations', 'Client expectations')}
      {b.same_hotels_as && <Kept label="Same hotels as" value={b.same_hotels_as} />}
      {withCs && (
        <>
          <ContactField value={b.may_contact} />
          <Field label="CS follow-up (clear when done)" name="cs_followup" wide>
            <textarea id="cs_followup" name="cs_followup" defaultValue={b.cs_followup ?? ''} rows={3} className="input" />
          </Field>
        </>
      )}
    </div>
  )
}

/** May we contact the client? A segmented choice (three options, always visible). `form` joins it to a form elsewhere. */
export function ContactField({ value, form }: { value?: Booking['may_contact']; form?: string }) {
  return (
    <fieldset>
      <legend className="label">May we contact the client?</legend>
      <div className="seg bg-[var(--hover)] w-fit max-w-full flex-wrap">
        {Object.entries(CONTACT_LABEL).map(([k, v]) => (
          <label key={k} className="seg-item relative">
            <input type="radio" name="may_contact" value={k} form={form} defaultChecked={(value ?? 'unrecorded') === k} />{v}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
