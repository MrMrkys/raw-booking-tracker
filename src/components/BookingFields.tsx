import { CONTACT_LABEL, MILESTONES, OTHER_DATES } from '@/lib/domain'
import type { Booking, StaffUser } from '@/lib/types'

type Props = { b?: Partial<Booking>; routes: { id: string; name: string; active?: boolean }[]; users: StaffUser[]; meId: string; canOverride: boolean }

export function Field({ label, name, children, wide }: { label: React.ReactNode; name: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={wide ? 'sm:col-span-2 md:col-span-3 xl:col-span-2' : ''}><label className="label" htmlFor={name}>{label}</label>{children}</div>
}
const txt = (name: string, v: unknown, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
  <input id={name} name={name} defaultValue={(v as string) ?? ''} className="input" {...extra} />
// Section headings run the full width so each section starts on its own row.
const H = ({ children }: { children: React.ReactNode }) => <h3 className="col-span-full font-semibold mt-4 first:mt-0 pt-4 first:pt-0 border-t border-line first:border-t-0">{children}</h3>

/** Booking details tab: route, references, trip, people, dates, price. */
export function BookingSection({ b = {}, routes, users, meId, canOverride }: Props) {
  const staff = users.filter((u) => u.active && u.role)
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-3">
      <H>Trip</H>
      <Field label="Route" name="route_id">
        <select id="route_id" name="route_id" required defaultValue={b.route_id ?? ''} className="input">
          <option value="" disabled>Choose a route</option>
          {routes.filter((r) => r.active !== false || r.id === b.route_id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </Field>
      <Field label="VT reference (leave blank until it exists in Vuetrip)" name="vt_ref">{txt('vt_ref', b.vt_ref)}</Field>
      <Field label="Other VT references (comma separated)" name="extra_vt_refs">{txt('extra_vt_refs', b.extra_vt_refs?.join(', '))}</Field>
      <Field label={b.insightly_url
        ? <a href={b.insightly_url} target="_blank" rel="noopener noreferrer" className="underline text-accent">Trip code: open in Insightly ↗</a>
        : 'Trip code'} name="trip_code">{txt('trip_code', b.trip_code)}</Field>
      <Field label="Insightly link (paste the booking's address from Insightly)" name="insightly_url" wide>
        {txt('insightly_url', b.insightly_url, { type: 'url', placeholder: 'https://crm.na1.insightly.com/details/Email/…', inputMode: 'url' })}
      </Field>
      <Field label="PAX count (from Insightly)" name="pax_count">{txt('pax_count', b.pax_count, { type: 'number', min: 1, max: 99, step: 1, inputMode: 'numeric' })}</Field>
      <Field label="Trip start date" name="trip_start_date">{txt('trip_start_date', b.trip_start_date, { type: 'date', required: true })}</Field>
      <Field label="Trip description" name="trip_description" wide>{txt('trip_description', b.trip_description)}</Field>

      <H>People</H>
      <Field label="Travel agent" name="travel_agent_name">{txt('travel_agent_name', b.travel_agent_name)}</Field>
      <Field label="Sales agent" name="sales_agent_id">
        <select id="sales_agent_id" name="sales_agent_id" required defaultValue={b.sales_agent_id ?? meId} className="input">
          {staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
        </select>
      </Field>
      <Field label="Ops owner" name="ops_owner_id">
        <select id="ops_owner_id" name="ops_owner_id" defaultValue={b.ops_owner_id ?? ''} className="input">
          <option value="">Not assigned</option>
          {staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
        </select>
      </Field>

      <H>Dates</H>
      {[...MILESTONES, ...OTHER_DATES].map((d) => <Field key={d.key} label={d.label} name={d.key}>{txt(d.key, b[d.key as keyof Booking], { type: 'date' })}</Field>)}
      <Field label="Date entered in group trip" name="date_entered_in_group">{txt('date_entered_in_group', b.date_entered_in_group, { type: 'date' })}</Field>
      {canOverride && (
        <Field label="Admin only: reason to save dates that break the date rules" name="override_reason" wide>{txt('override_reason', '')}</Field>
      )}

      <H>Price and margin (AUD)</H>
      <Field label="Sale price per person" name="price_pp">{txt('price_pp', b.price_pp, { inputMode: 'decimal' })}</Field>
      <Field label="Discount per person" name="discount_pp">{txt('discount_pp', b.discount_pp, { inputMode: 'decimal' })}</Field>
      <Field label="Net price per person" name="net">
        <input id="net" disabled value={b.net_price_pp ?? ''} className="input" aria-describedby="net-help" />
        <p id="net-help" className="text-xs text-muted mt-1">Calculated: price minus discount.</p>
      </Field>
      <Field label="Margin at sell, before discount (%)" name="margin_before_dis">{txt('margin_before_dis', b.margin_before_dis, { inputMode: 'decimal' })}</Field>
      <Field label="Margin at sell, after discount (%)" name="margin_after_dis">{txt('margin_after_dis', b.margin_after_dis, { inputMode: 'decimal' })}</Field>
      <Field label="Margin at confirmation (%)" name="margin_at_confirmation">{txt('margin_at_confirmation', b.margin_at_confirmation, { inputMode: 'decimal' })}</Field>
      <Field label="Margin at booked (%)" name="margin_at_booked">{txt('margin_at_booked', b.margin_at_booked, { inputMode: 'decimal' })}</Field>
    </div>
  )
}

/** Other details / special requests tab. */
export function RequestsSection({ b = {} }: { b?: Partial<Booking> }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-3">
      <Field label="Special requests" name="special_requests" wide><textarea id="special_requests" name="special_requests" defaultValue={b.special_requests ?? ''} rows={4} className="input" /></Field>
      <Field label="Client expectations" name="client_expectations" wide><textarea id="client_expectations" name="client_expectations" defaultValue={b.client_expectations ?? ''} rows={4} className="input" /></Field>
      <Field label="Same hotels as (VT reference or booking)" name="same_hotels_as">{txt('same_hotels_as', b.same_hotels_as)}</Field>
      <Field label="CS: may we contact the client?" name="may_contact">
        <select id="may_contact" name="may_contact" defaultValue={b.may_contact ?? 'unrecorded'} className="input">
          {Object.entries(CONTACT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label="CS follow-up (clear when done)" name="cs_followup" wide>
        <textarea id="cs_followup" name="cs_followup" defaultValue={b.cs_followup ?? ''} rows={3} className="input" />
      </Field>
    </div>
  )
}
