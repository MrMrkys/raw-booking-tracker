-- Bookings created from Insightly: the Opportunity number (unique) and a review flag.
alter table bookings
  add column insightly_id bigint,
  add column source text not null default 'manual' check (source in ('manual', 'import', 'insightly')),
  add column needs_review boolean not null default false;

create unique index bookings_insightly_id_key on bookings (insightly_id) where insightly_id is not null;
