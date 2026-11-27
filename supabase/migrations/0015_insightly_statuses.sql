-- Booking statuses follow the Insightly Current State (spec FR-014, owner decisions 27 Nov 2026: OQ3, OQ6).
-- Existing bookings: WON if the deposit is paid, otherwise Open. Cancelled bookings become LOST, since a cancelled
-- booking is not a won sale. The old status is kept as read-only legacy data, and each change is written to the
-- change history by the update below. A finished trip is shown by a date badge in the app, not by a status.
alter table bookings alter column status drop default;
alter table bookings alter column status type text using status::text;
drop type booking_status;
create type booking_status as enum ('open', 'won', 'lost', 'abandoned', 'suspended');

update bookings set
  legacy = legacy || jsonb_build_object('Status before 27 Nov 2026', initcap(status)),
  status = case when status = 'cancelled' then 'lost' when deposit_paid is not null then 'won' else 'open' end;

alter table bookings alter column status type booking_status using status::booking_status;
alter table bookings alter column status set default 'open';
