-- CS desk rebuild. Spec: docs/superpowers/specs/2026-12-10-cs-desk-rebuild-design.md

-- The sheet's Welcome, Thank You and Camino rows.
create table cs_list (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome', 'thanks', 'camino')),
  due date not null,
  client text not null,
  tour text, code text, route text, reference text, town text, supplier text, person text,
  status text not null default 'todo' check (status in ('todo', 'done', 'skip', 'duplicate', 'none', 'unrecorded')),
  notes text check (length(notes) <= 5000),
  duplicate_of uuid references cs_list (id) on delete set null deferrable initially deferred,  -- deferred, so a backup restores in any order
  source_key text unique, edited_at timestamptz
);
create index cs_list_due_idx on cs_list (kind, due);

create table cs_log (
  id uuid primary key default gen_random_uuid(),
  sent_on date not null,
  reference text not null check (length(trim(reference)) between 1 and 300),
  person text check (length(person) <= 100), route text check (length(route) <= 100), type text check (length(type) <= 100),
  response text check (length(response) <= 5000),
  message_id uuid references cs_messages (id) on delete cascade,   -- Undo deletes the message, and this with it
  list_id uuid references cs_list (id) on delete cascade,
  source_key text unique, edited_at timestamptz
);
create index cs_log_sent_idx on cs_log (sent_on desc);
create index cs_log_message_idx on cs_log (message_id);
create index cs_log_list_idx on cs_log (list_id);

create table cs_triage (
  id uuid primary key default gen_random_uuid(),
  raised_on date,
  reference text not null check (length(trim(reference)) between 1 and 100),
  priority smallint check (priority between 1 and 4),
  issue text not null check (length(trim(issue)) between 1 and 5000),
  route text check (length(route) <= 100), assigned_by text check (length(assigned_by) <= 100), assigned_to text check (length(assigned_to) <= 100),
  resolution text check (length(resolution) <= 5000),
  open boolean generated always as (length(trim(coalesce(resolution, ''))) = 0) stored,
  source_key text unique, edited_at timestamptz
);

create table cs_work (
  id uuid primary key default gen_random_uuid(),
  logged_at timestamptz not null default now(),
  person text not null check (length(trim(person)) between 1 and 100),
  task text not null check (length(trim(task)) between 1 and 2000),
  type text,
  status text not null default 'done' check (status in ('done', 'in_progress', 'not_started')),
  open boolean generated always as (status <> 'done') stored,
  notes text check (length(notes) <= 5000),
  message_id uuid references cs_messages (id) on delete cascade,
  list_id uuid references cs_list (id) on delete cascade,
  source_key text unique, edited_at timestamptz
);
create index cs_work_logged_idx on cs_work (logged_at desc);
create index cs_work_message_idx on cs_work (message_id);
create index cs_work_list_idx on cs_work (list_id);

-- ---------- marking something done writes the productivity row, and the log row for welcome and Camino ----------
create function cs_uploading() returns boolean language sql stable set search_path = public as $$ select current_setting('app.cs_upload', true) = 'on' $$;

create function cs_route(p_destination text) returns text language sql immutable set search_path = public as $$
  select case p_destination when 'camino' then 'Camino' when 'uk' then 'UK' when 'au' then 'Australia' when 'nz' then 'New Zealand'
    when 'alps' then 'Alps' when 'it' then 'Italy' when 'jp' then 'Japan' else p_destination end
$$;

create function cs_record_send(p_kind text, p_reference text, p_route text, p_notes text, p_message uuid, p_list uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who text := coalesce((select display_name from app_users where id = auth.uid()), 'Unknown');
begin
  insert into cs_work (person, task, type, notes, message_id, list_id) values (who,
    'Sent Push Notification - ' || case p_kind when 'welcome' then 'Welcome Letter' when 'thanks' then 'Thank You Letter' else 'RAW Recommendation' end,
    'Push notifications', p_notes, p_message, p_list);
  if p_kind in ('welcome', 'camino') then
    insert into cs_log (sent_on, reference, person, route, type, message_id, list_id) values ((now() at time zone 'Asia/Manila')::date, left(p_reference, 300), who, left(p_route, 100),
      case p_kind when 'welcome' then 'Welcome letter' else 'Raw recommendations' end, p_message, p_list);
  end if;
end $$;
revoke execute on function cs_record_send(text, text, text, text, uuid, uuid) from public, anon, authenticated;

create function cs_message_sent() returns trigger language plpgsql security definer set search_path = public as $$
declare ref text := (select coalesce(nullif(vt_ref, ''), nullif(trip_code, '')) from bookings where id = new.booking_id);
begin
  if new.state = 'sent' and new.kind in ('welcome', 'thanks') then
    perform cs_record_send(new.kind, coalesce(ref, new.client_name), cs_route(new.destination), concat_ws(' - ', ref, new.client_name), new.id, null);
  end if;
  return null;
end $$;
create trigger cs_message_sent after insert on cs_messages for each row execute function cs_message_sent();

create function cs_list_changed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if cs_uploading() or new.status = old.status then return null; end if;
  if new.status = 'done' then
    perform cs_record_send(new.kind, coalesce(nullif(new.reference, ''), nullif(new.code, ''), new.client), new.route,
      concat_ws(' - ', coalesce(nullif(new.reference, ''), new.code), case when new.kind = 'camino' then new.town else new.client end), null, new.id);
    if new.kind = 'camino' then   -- the same night entered again is not sent again
      update cs_list set status = 'duplicate', duplicate_of = new.id
      where kind = 'camino' and id <> new.id and status in ('todo', 'unrecorded') and due = new.due and reference = new.reference
        and lower(coalesce(town, '')) = lower(coalesce(new.town, '')) and lower(coalesce(supplier, '')) = lower(coalesce(new.supplier, ''));
    end if;
  elsif old.status = 'done' then
    delete from cs_work where list_id = new.id;
    delete from cs_log where list_id = new.id;
    update cs_list set status = 'todo', duplicate_of = null where duplicate_of = new.id;
  end if;
  return null;
end $$;
create trigger cs_list_changed after update on cs_list for each row execute function cs_list_changed();

-- A reply written in the log also shows on the booking's Messages tab.
create function cs_log_reply() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update cs_messages set reply = new.response where id = new.message_id and reply is distinct from new.response;
  return null;
end $$;
create trigger cs_log_reply after update of response on cs_log for each row when (new.message_id is not null) execute function cs_log_reply();

-- ---------- edits are stamped and audited; an upload is one audit line ----------
create function cs_stamp() returns trigger language plpgsql set search_path = public as $$
begin
  if not public.cs_uploading() then new.edited_at := now(); end if;
  return new;
end $$;

create function audit_cs_row() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if cs_uploading() then return null; end if;
  insert into audit_events (event_type, actor_id, detail) values (tg_table_name || '_' || lower(tg_op), auth.uid(), jsonb_build_object(
    'before', case when tg_op <> 'INSERT' then to_jsonb(old) end, 'after', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
revoke execute on function cs_message_sent(), cs_list_changed(), cs_log_reply(), cs_stamp(), audit_cs_row() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['cs_list', 'cs_log', 'cs_triage', 'cs_work'] loop
    execute format('create trigger stamp before update on %I for each row execute function cs_stamp()', t);
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_cs_row()', t);
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using ((select can(''cs.desk'')))', t || '_read', t);
    execute format('create policy %I on %I for insert with check ((select can(''cs.desk'')))', t || '_insert', t);
    execute format('create policy %I on %I for update using ((select can(''cs.desk''))) with check ((select can(''cs.desk'')))', t || '_update', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;
-- Only these columns can be written by staff: what links a row to its send, or to the sheet, cannot.
grant update (status, person, reference, notes) on cs_list to authenticated;
grant insert (sent_on, reference, person, route, type, response), update (sent_on, reference, person, route, type, response) on cs_log to authenticated;
grant insert (raised_on, reference, priority, issue, route, assigned_by, assigned_to, resolution), update (raised_on, reference, priority, issue, route, assigned_by, assigned_to, resolution) on cs_triage to authenticated;
grant insert (logged_at, person, task, type, status, notes), update (logged_at, person, task, type, status, notes) on cs_work to authenticated;

-- ---------- reading ----------
-- Daily tasks: the sheet's rows and RAW's own, in one list. Runs as the caller, so row-level security applies.
create function cs_daily() returns table (src text, id uuid, kind text, due date, client text, first_name text, tour text, code text, route text,
  reference text, town text, supplier text, status text, person text, notes text, booking_id uuid, message_id uuid, about text)
language sql stable security invoker set search_path = public as $$
  select 'sheet', l.id, l.kind, l.due, l.client, null, l.tour, l.code, l.route, l.reference, l.town, l.supplier, l.status, l.person, l.notes, null::uuid, null::uuid, concat_ws(' ', l.route, l.tour)
  from cs_list l
  union all
  select 'raw', d.traveller_id, d.kind, d.due, trim(concat_ws(' ', d.first_name, d.surname)), d.first_name, null, d.trip_code, cs_route(d.destination), null, null, null, 'todo', null, null, d.booking_id, null, d.about
  from cs_due('9999-12-31') d
  union all
  select 'raw', coalesce(m.traveller_id, m.id), m.kind, m.message_date, m.client_name, t.first_name, null, b.trip_code, cs_route(m.destination), null, null, null,
    case m.state when 'sent' then 'done' else 'skip' end, u.display_name, m.reason, m.booking_id, m.id, concat_ws(' ', b.trip_description, b.opportunity_name)
  from cs_messages m left join travellers t on t.id = m.traveller_id left join bookings b on b.id = m.booking_id left join app_users u on u.id = m.done_by
  where m.kind in ('welcome', 'thanks')
$$;

create function cs_counts(p_today date, p_end date) returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'daily', (select jsonb_object_agg(k, jsonb_build_object('today', t, 'overdue', o)) from (
      select k, count(d.id) filter (where d.due >= p_today) t, count(d.id) filter (where d.due < p_today) o
      from unnest(array['welcome', 'thanks', 'camino']) k left join cs_daily() d on d.kind = k and d.status = 'todo' and d.due <= p_end group by k) x),
    'log', (select count(*) from cs_log), 'triage', (select count(*) from cs_triage where open), 'work', (select count(*) from cs_work where open),
    'templates', (select count(*) from cs_templates where active))
$$;

create function cs_routes(p_kind text, p_from date, p_to date, p_status text) returns table (route text, n bigint)
language sql stable security invoker set search_path = public as $$
  select coalesce(d.route, ''), count(*) from cs_daily() d
  where d.kind = p_kind and (p_from is null or d.due >= p_from) and (p_to is null or d.due <= p_to) and (p_status is null or d.status = p_status)
  group by 1 order by 2 desc, 1
$$;

create function cs_options() returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'log_person', (select jsonb_agg(v order by v) from (select distinct person v from cs_log where person <> '') x),
    'log_route', (select jsonb_agg(v order by v) from (select distinct route v from cs_log where route <> '') x),
    'log_type', (select jsonb_agg(v order by v) from (select distinct type v from cs_log where type <> '') x),
    'triage_route', (select jsonb_agg(v order by v) from (select distinct route v from cs_triage where route <> '') x),
    'triage_by', (select jsonb_agg(v order by v) from (select distinct assigned_by v from cs_triage where assigned_by <> '') x),
    'triage_to', (select jsonb_agg(v order by v) from (select distinct assigned_to v from cs_triage where assigned_to <> '') x),
    'work_type', (select jsonb_agg(v order by v) from (select distinct type v from cs_work where type <> '') x),
    'list_person', (select jsonb_agg(v order by v) from (select distinct person v from cs_daily() where person <> '') x),
    'work_person', (select jsonb_agg(jsonb_build_array(person, n, o) order by n desc, person) from (select person, count(*) n, count(*) filter (where open) o from cs_work group by person) x))
$$;

-- One report's rows as plain arrays, so the 1,000-row page limit does not apply; src/lib/cs-report.ts adds them up.
create function cs_report(p_report text, p_from date, p_to date) returns jsonb language sql stable security invoker set search_path = public as $$
  select coalesce(case p_report
    when 'log' then (select jsonb_agg(jsonb_build_array(sent_on, reference, person, route, type, length(trim(coalesce(response, ''))) > 0)) from cs_log
      where (p_from is null or sent_on >= p_from) and (p_to is null or sent_on <= p_to))
    when 'triage' then (select jsonb_agg(jsonb_build_array(raised_on, reference, assigned_to, route, priority, open)) from cs_triage
      where (p_from is null or raised_on >= p_from) and (p_to is null or raised_on <= p_to))
    when 'work' then (select jsonb_agg(jsonb_build_array(d, h, person, type, status)) from (select (logged_at at time zone 'Asia/Manila')::date d,
        extract(hour from logged_at at time zone 'Asia/Manila')::int h, person, type, status from cs_work) x
      where (p_from is null or d >= p_from) and (p_to is null or d <= p_to))
    when 'welcome' then (select jsonb_agg(jsonb_build_array(due, person, route, status)) from cs_daily() where kind = 'welcome' and (p_from is null or due >= p_from) and (p_to is null or due <= p_to))
    when 'thanks' then (select jsonb_agg(jsonb_build_array(due, person, route, status)) from cs_daily() where kind = 'thanks' and (p_from is null or due >= p_from) and (p_to is null or due <= p_to))
  end, '[]')
$$;

-- ---------- uploading the sheet ----------
-- All or nothing. New rows are added, sheet rows nobody changed in RAW are updated, changed ones are left alone, none is deleted.
-- The first upload is about 6,400 rows, so it gets longer than the usual 8 seconds.
create function cs_upload(p_rows jsonb, p_save boolean) returns jsonb
language plpgsql security definer set search_path = public set statement_timeout = '60s' as $$
declare t text; cols text; tcols text; ecols text; res jsonb := '{}'; one jsonb;
begin
  if not can('cs.manage') then raise exception 'You do not have permission to do this'; end if;
  if p_save then perform set_config('app.cs_upload', 'on', true); end if;
  for t, cols in values ('cs_list', 'kind,due,client,tour,code,route,reference,town,supplier,person,status,notes'), ('cs_log', 'sent_on,reference,person,route,type,response'),
      ('cs_triage', 'raised_on,reference,priority,issue,route,assigned_by,assigned_to,resolution'), ('cs_work', 'logged_at,person,task,type,status,notes') loop
    tcols := 'o.' || replace(cols, ',', ',o.');
    ecols := 'r.' || replace(cols, ',', ',r.');
    execute format('select jsonb_build_object(''new'', count(*) filter (where o.id is null), ''kept'', count(*) filter (where o.edited_at is not null),
        ''changed'', count(*) filter (where o.id is not null and o.edited_at is null and (%s) is distinct from (%s)))
      from jsonb_populate_recordset(null::public.%I, $1) r left join public.%I o on o.source_key = r.source_key', ecols, tcols, t, t) into one using coalesce(p_rows -> t, '[]');
    res := res || jsonb_build_object(t, one);
    if p_save then
      execute format('insert into public.%I as o (%s, source_key) select %s, r.source_key from jsonb_populate_recordset(null::public.%I, $1) r
        on conflict (source_key) do update set (%s) = row(%s) where o.edited_at is null and (%s) is distinct from (%s)',
        t, cols, ecols, t, cols, replace(ecols, 'r.', 'excluded.'), tcols, replace(ecols, 'r.', 'excluded.')) using coalesce(p_rows -> t, '[]');
    end if;
  end loop;
  if p_save then
    perform set_config('app.cs_upload', '', true);
    insert into audit_events (event_type, actor_id, detail) values ('cs_upload', auth.uid(), res);
  end if;
  return res;
end $$;

revoke execute on function cs_uploading(), cs_route(text), cs_daily(), cs_counts(date, date), cs_routes(text, date, date, text), cs_options(), cs_report(text, date, date), cs_upload(jsonb, boolean) from public, anon;
grant execute on function cs_uploading(), cs_route(text), cs_daily(), cs_counts(date, date), cs_routes(text, date, date, text), cs_options(), cs_report(text, date, date), cs_upload(jsonb, boolean) to authenticated;
grant execute on function cs_uploading() to service_role;
