-- Hotel reservation item and supplier states (spec FR-020, FR-025 to FR-028, decisions of 27 Nov 2026).
-- Hotel, Transfers and Bags use Pending confirmation / Almost complete / Complete / Cancelled; Docs and App keep
-- Not done / Done / Not applicable. Not applicable stays allowed on the supplier items too, so a booking that needs no
-- transfers or bags does not show them as outstanding.
-- Existing Transfers and Bags values convert in place (Done to Complete, Not done to Pending confirmation) and keep
-- who and when; every later change is in the change history (FR-027).

alter type checklist_item rename to checklist_item_old;
create type checklist_item as enum ('docs_ready', 'app_created', 'hotel_reservation', 'transfers_booked', 'bags_booked');
alter table checklist_items alter column item type checklist_item using item::text::checklist_item;
drop type checklist_item_old;

alter table checklist_items alter column status drop default;
alter type checklist_status rename to checklist_status_old;
create type checklist_status as enum (
  'not_done', 'done', 'not_applicable', 'pending_confirmation', 'almost_complete', 'complete', 'cancelled');
alter table checklist_items alter column status type checklist_status using (
  case
    when item in ('transfers_booked', 'bags_booked') and status::text = 'done' then 'complete'
    when item in ('transfers_booked', 'bags_booked') and status::text = 'not_done' then 'pending_confirmation'
    else status::text
  end)::checklist_status;
drop type checklist_status_old;

alter table checklist_items add constraint checklist_status_fits_item check (
  case when item in ('hotel_reservation', 'transfers_booked', 'bags_booked')
    then status in ('pending_confirmation', 'almost_complete', 'complete', 'cancelled', 'not_applicable')
    else status in ('not_done', 'done', 'not_applicable')
  end);

create or replace function create_checklist() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into checklist_items (booking_id, item, status)
  select new.id, i,
         case when i in ('hotel_reservation', 'transfers_booked', 'bags_booked') then 'pending_confirmation' else 'not_done' end::checklist_status
  from unnest(enum_range(null::checklist_item)) as i;
  return new;
end $$;

insert into checklist_items (booking_id, item, status)
select id, 'hotel_reservation', 'pending_confirmation' from bookings
on conflict do nothing;
