-- Trip end date (Insightly Return/End date). Insightly owns it like trip_start_date.
alter table bookings add column if not exists trip_end_date date;

-- Same as 0018 with 'trip_end_date' added to owned. Same signature, so 0018's revoke still applies.
create or replace function apply_insightly_update(p_booking uuid, p_patch jsonb, p_lead jsonb)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  owned text[] := array['trip_code', 'vt_ref', 'trip_start_date', 'trip_end_date', 'trip_description', 'opportunity_name', 'status', 'date_booked',
    'deposit_paid', 'price_pp', 'discount_pp', 'pax_count', 'date_leaving_aus', 'travel_agent_name', 'sales_agent_id',
    'special_requests', 'client_expectations'];
  lead_owned text[] := array['first_name', 'surname', 'room_type', 'bike_height', 'dietary_medical'];
  b bookings;
  t travellers;
  cur jsonb;
  k text;
  v jsonb;
  sets text[] := '{}';
  seen jsonb := '{}';
  changed text[] := '{}';
begin
  select k2 into k from jsonb_object_keys(coalesce(p_lead, '{}')) k2 where not k2 = any(lead_owned) limit 1;
  if k is not null then raise exception 'Field % is not owned by Insightly', k; end if;
  perform set_config('app.change_source', 'insightly', true);
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'No booking %', p_booking; end if;
  cur := to_jsonb(b);
  for k, v in select * from jsonb_each(coalesce(p_patch, '{}')) loop
    if not k = any(owned) then raise exception 'Field % is not owned by Insightly', k; end if;
    if v = 'null'::jsonb then continue; end if;
    seen := seen || jsonb_build_object(k, v);
    if b.insightly_values -> k = v then continue; end if;           -- Insightly unchanged: keep the app's value
    if cur -> k = v then continue; end if;                          -- already the same
    if k = 'deposit_paid' and b.deposit_paid is not null then continue; end if;
    sets := sets || format('%I = r.%I', k, k);
    changed := changed || k;
  end loop;
  if cardinality(sets) > 0 then
    execute format('update bookings b set %s from jsonb_populate_record(null::bookings, $1) r where b.id = $2', array_to_string(sets, ', '))
      using p_patch, p_booking;
  end if;
  if seen <> '{}'::jsonb then
    update bookings set insightly_values = insightly_values || seen where id = p_booking;
  end if;

  select * into t from travellers where booking_id = p_booking and is_lead limit 1;
  if found and p_lead is not null and p_lead <> '{}'::jsonb then
    cur := to_jsonb(t);
    sets := '{}';
    seen := '{}';
    for k, v in select * from jsonb_each(p_lead) loop
      if not k = any(lead_owned) then raise exception 'Field % is not owned by Insightly', k; end if;
      if v = 'null'::jsonb then continue; end if;
      seen := seen || jsonb_build_object(k, v);
      if t.insightly_values -> k = v then continue; end if;
      if cur -> k = v then continue; end if;
      sets := sets || format('%I = r.%I', k, k);
      changed := changed || ('lead.' || k);
    end loop;
    if cardinality(sets) > 0 then
      execute format('update travellers x set %s from jsonb_populate_record(null::travellers, $1) r where x.id = $2', array_to_string(sets, ', '))
        using p_lead, t.id;
    end if;
    if seen <> '{}'::jsonb then
      update travellers set insightly_values = insightly_values || seen where id = t.id;
    end if;
  end if;
  return changed;
end $$;
