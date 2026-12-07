-- One-off cross-check of the bookings from the old sheets against Insightly (owner, 7 Dec 2026).
-- MJ mapped every traveller of those bookings to their own Insightly opportunity. Each row here is one traveller and the
-- opportunity it was mapped to. Admin > Insightly cross-check reads each opportunity (read-only towards Insightly),
-- stores what would change, and only on Apply links the traveller (travellers.insightly_id, so the Travellers tab shows
-- the link) and updates the booking through the normal sync rules (history logged, a blank never clears).
-- Temporary: drop the table once the cross-check is done.
create table insightly_crosscheck (
  traveller_id uuid primary key references travellers (id) on delete cascade,
  booking_id uuid not null references bookings (id) on delete cascade,
  opportunity_id bigint not null,
  -- The lead traveller's opportunity carries the booking's own fields (trip, dates, price, status).
  booking_opp boolean not null default false,
  checked_at timestamptz,
  -- [{ "field": "trip_code" | "traveller.room_type" | ..., "app": text, "insightly": text }]
  diffs jsonb not null default '[]',
  checks text[] not null default '{}',
  -- Why this row is not applied with the rest (start date or trip differs, closed opportunity, already on another booking).
  hold text,
  error text,
  applied_at timestamptz,
  applied_fields text[]
);
create index insightly_crosscheck_booking on insightly_crosscheck (booking_id);
create unique index insightly_crosscheck_opp on insightly_crosscheck (opportunity_id);

-- Server key only: no policies, so signed-in users cannot read it directly; the admin page uses the server key.
alter table insightly_crosscheck enable row level security;
revoke all on insightly_crosscheck from anon, authenticated;
