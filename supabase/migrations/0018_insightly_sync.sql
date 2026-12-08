-- Spec 004: Insightly booking sync. Insightly updates existing bookings, only on the fields it owns, and every change
-- it makes shows in the change history with source "insightly". Owner decisions 28 Nov 2026.

-- The opportunity name is stored and searchable (FR-014).
alter table bookings add column opportunity_name text;

-- The last value received from Insightly for each field it owns. The sync overwrites a field only when Insightly's value
-- changed since the last sync, so an admin's edit in the app stays until Insightly itself changes that field (FR-009a).
-- Its keys are also the fields the app shows with an "Insightly" badge, read-only for non-admins (FR-009).
alter table bookings add column insightly_values jsonb not null default '{}';
alter table travellers add column insightly_values jsonb not null default '{}';

-- Who made a change: staff in the app, or the Insightly sync (FR-008).
alter table change_history add column source text not null default 'app' check (source in ('app', 'insightly'));

create or replace function log_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  k text;
  bid uuid := (case when tg_table_name = 'bookings' then r ->> 'id' else r ->> 'booking_id' end)::uuid;
  rid text := coalesce(r ->> 'id', concat_ws('/', r ->> 'booking_id', r ->> 'item'));
  src text := case when current_setting('app.change_source', true) = 'insightly' then 'insightly' else 'app' end;
begin
  if tg_op = 'INSERT' and tg_table_name = 'checklist_items' then
    return null;                        -- the four empty items are noise; changes to them are logged
  end if;
  if tg_op = 'UPDATE' then
    for k in select key from jsonb_each(n) loop
      -- insightly_values is bookkeeping for the sync, not a change anyone made
      if k not in ('updated_at', 'updated_by', 'insightly_values') and n -> k is distinct from o -> k then
        insert into change_history (booking_id, table_name, row_id, action, field, old_value, new_value, changed_by, source)
        values (bid, tg_table_name, rid, 'update', k, o ->> k, n ->> k, auth.uid(), src);
      end if;
    end loop;
  else
    insert into change_history (booking_id, table_name, row_id, action, old_value, new_value, changed_by, source)
    values (bid, tg_table_name, rid, lower(tg_op), o::text, n::text, auth.uid(), src);
  end if;
  return null;
end $$;

-- Applies Insightly's values to one booking and its lead traveller in one transaction. Only the fields Insightly owns
-- are accepted. A field changes only when Insightly's value differs from the last one received AND from the current
-- value. Blank values are never sent (the app leaves them out), so a blank in Insightly never clears app data.
-- The deposit date is only filled when blank. Returns the names of the fields that changed.
create function apply_insightly_update(p_booking uuid, p_patch jsonb, p_lead jsonb)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  owned text[] := array['trip_code', 'vt_ref', 'trip_start_date', 'trip_description', 'opportunity_name', 'status', 'date_booked',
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

-- Only the server (service role) calls it: never signed-in users or the public.
revoke execute on function apply_insightly_update(uuid, jsonb, jsonb) from public, anon, authenticated;

-- When the catch-up sweep last finished (FR-002). One row.
create table insightly_sync_state (
  id boolean primary key default true check (id),
  last_swept_at timestamptz,
  last_result jsonb not null default '{}'
);
insert into insightly_sync_state (id) values (true);
alter table insightly_sync_state enable row level security;
create policy sync_state_read on insightly_sync_state for select using (can('admin.settings'));
revoke insert, update, delete, truncate on insightly_sync_state from anon, authenticated;
