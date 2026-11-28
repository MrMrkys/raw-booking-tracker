-- The website creates one Insightly opportunity per passenger. Passengers travelling together become one booking
-- (owner, 28 Nov 2026): each traveller keeps their own opportunity number, and staff choose the lead passenger.

-- Each traveller's own Insightly opportunity.
alter table travellers add column insightly_id bigint unique;
-- What finds the other passengers of a group: "<trip code>|<group name from the opportunity title>", lower case.
alter table bookings add column insightly_group text;
create index bookings_insightly_group on bookings (insightly_group) where insightly_group is not null;

-- Bookings created from Insightly so far: their lead traveller came from the booking's own opportunity.
update travellers t set insightly_id = b.insightly_id
from bookings b
where t.booking_id = b.id and t.is_lead and b.source = 'insightly' and b.insightly_id is not null
  and not exists (select 1 from travellers x where x.insightly_id = b.insightly_id);

-- Insightly's values for one traveller (the person on that traveller's own opportunity). Same rules as
-- apply_insightly_update: owned fields only, a blank never clears, a value changes only when Insightly's value changed.
-- "status" is that passenger's opportunity state: it is only remembered, so the app can note when it changes.
create function apply_insightly_traveller(p_traveller uuid, p_patch jsonb)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  owned text[] := array['first_name', 'surname', 'room_type', 'bike_height', 'dietary_medical', 'status'];
  t travellers;
  cur jsonb;
  k text;
  v jsonb;
  sets text[] := '{}';
  seen jsonb := '{}';
  changed text[] := '{}';
begin
  perform set_config('app.change_source', 'insightly', true);
  select * into t from travellers where id = p_traveller for update;
  if not found then raise exception 'No traveller %', p_traveller; end if;
  cur := to_jsonb(t);
  for k, v in select * from jsonb_each(coalesce(p_patch, '{}')) loop
    if not k = any(owned) then raise exception 'Field % is not owned by Insightly', k; end if;
    if v = 'null'::jsonb then continue; end if;
    seen := seen || jsonb_build_object(k, v);
    if t.insightly_values -> k = v then continue; end if;
    if k = 'status' then changed := changed || k; continue; end if;   -- remembered only
    if cur -> k = v then continue; end if;
    sets := sets || format('%I = r.%I', k, k);
    changed := changed || k;
  end loop;
  if cardinality(sets) > 0 then
    execute format('update travellers x set %s from jsonb_populate_record(null::travellers, $1) r where x.id = $2', array_to_string(sets, ', '))
      using p_patch, p_traveller;
  end if;
  if seen <> '{}'::jsonb then
    update travellers set insightly_values = insightly_values || seen where id = p_traveller;
  end if;
  return changed;
end $$;
revoke execute on function apply_insightly_traveller(uuid, jsonb) from public, anon, authenticated;
