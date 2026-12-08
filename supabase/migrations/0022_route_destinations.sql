-- Every destination works like Camino: a route belongs to a destination, and a booking takes its route's
-- destination (client issues already copy theirs from the booking, 0009). Spec: docs/superpowers/specs/2026-12-08-destination-views-design.md

-- Italy and Japan join the destinations.
alter table bookings drop constraint bookings_destination_check;
alter table tasks drop constraint tasks_destination_check;
alter table bulletins drop constraint bulletins_destination_check;
alter table complaints drop constraint complaints_destination_check;
alter table bookings add constraint bookings_destination_check check (destination in ('camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'));
alter table tasks add constraint tasks_destination_check check (destination in ('camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'));
alter table bulletins add constraint bulletins_destination_check check (destination in ('camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'));
alter table complaints add constraint complaints_destination_check check (destination in ('camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'));

alter table routes add column destination text not null default 'camino'
  check (destination in ('camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'));

-- Owner's trip-code mapping, 2026-12-08. The longest prefix wins, so ITD beats IT. New codes (Swiss, French,
-- Austrian) are added by staff in Admin -> Routes, not here.
insert into routes (name, code_prefix, destination) values
  ('United Kingdom', 'UK', 'uk'),
  ('Australia', 'AU', 'au'),
  ('New Zealand', 'NZ', 'nz'),
  ('Italy', 'IT', 'it'),
  ('Dolomites', 'ITD', 'alps'),
  ('St Olavs Way', 'NOS', 'alps'),
  ('NOL', 'NOL', 'alps'),
  ('Slovenia', 'SLO', 'alps'),
  ('Japan', 'JP', 'jp'),
  ('Madeira Island (Portugal)', 'POM', 'camino')
on conflict (name) do nothing;

-- A booking's destination follows its route, whoever saves it (Insightly intake, the form, a route change).
create function set_booking_destination() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select destination into new.destination from routes where id = new.route_id;
  return new;
end $$;
revoke execute on function set_booking_destination() from public, anon, authenticated;
create trigger booking_destination before insert or update of route_id on bookings
  for each row execute function set_booking_destination();

-- Client issues stay with their booking when it moves to another destination (0009 only copies on insert).
create function follow_booking_destination() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update complaints set destination = new.destination where booking_id = new.id;
  return null;
end $$;
revoke execute on function follow_booking_destination() from public, anon, authenticated;
create trigger complaints_follow_booking after update on bookings
  for each row when (old.destination is distinct from new.destination) execute function follow_booking_destination();

-- Refiling a route under another destination (Admin -> Routes) moves the bookings on it, and so their issues.
create function follow_route_destination() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update bookings set destination = new.destination where route_id = new.id;
  return null;
end $$;
revoke execute on function follow_route_destination() from public, anon, authenticated;
create trigger bookings_follow_route after update of destination on routes
  for each row when (old.destination is distinct from new.destination) execute function follow_route_destination();
