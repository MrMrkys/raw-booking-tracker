-- Booking Tracker schema. Spec: specs/001-booking-tracker-camino/spec.md

create type app_role as enum ('sales_agent', 'operations', 'manila', 'finance', 'admin');
create type booking_status as enum ('active', 'completed', 'cancelled');
create type checklist_item as enum ('docs_ready', 'app_created', 'transfers_booked', 'bags_booked');
create type checklist_status as enum ('not_done', 'done', 'not_applicable');
create type note_category as enum ('general', 'sales', 'ops', 'manila', 'finance', 'on_trail');
create type log_kind as enum ('ops', 'manila');
create type room_type as enum ('single', 'double_twin');
create type addon_state as enum ('requested', 'confirmed');

-- ---------- users, roles, permissions (FR-001..FR-006) ----------

create table app_users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null,
  initials text,
  role app_role,                       -- null = signed in but no role yet (US1.5)
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- FR-001: the company-domain rule lives in the database, so no sign-in path can skip it.
create function enforce_company_domain() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(new.email, '')) !~ '^[^@\s]+@rawtravel\.com$' then
    raise exception 'Only rawtravel.com accounts may sign in';
  end if;
  return new;
end $$;

create trigger enforce_company_domain
  before insert or update of email on auth.users
  for each row execute function enforce_company_domain();

create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into app_users (id, email, display_name)
  values (new.id, lower(new.email),
          coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- FR-005 (spec): permissions are data, not code.
create table role_permissions (
  role app_role not null,
  permission text not null,
  primary key (role, permission)
);

insert into role_permissions (role, permission)
select r, p
from unnest(enum_range(null::app_role)) as r,
     unnest(array['bookings.read', 'bookings.write']) as p;

insert into role_permissions (role, permission)
select 'admin', unnest(array['admin.users', 'admin.import', 'admin.export', 'admin.delete',
                             'admin.routes', 'admin.reassign', 'admin.override_dates', 'admin.audit']);

create function my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  select rp.permission
  from app_users u join role_permissions rp on rp.role = u.role
  where u.id = auth.uid() and u.active and lower(u.email) like '%@rawtravel.com'
$$;

create function can(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from my_permissions() p where p = perm)
$$;

-- ---------- reference data ----------

create table routes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code_prefix text,                     -- import suggests a route from the trip-code prefix (FR-013)
  active boolean not null default true
);

insert into routes (name) values
  ('Camino Francés'), ('Camino Portugués'), ('Camino del Norte'), ('Camino Primitivo'), ('Le Puy');

create table group_trips (
  id uuid primary key default gen_random_uuid(),
  trip_code text,
  description text not null,
  group_vt_ref text,
  room_mix text,
  is_full boolean not null default false,
  waitlist_note text,
  created_at timestamptz not null default now()
);

create table import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  route_id uuid references routes (id),
  sales_agent_id uuid references app_users (id),
  created_by uuid default auth.uid() references app_users (id),
  created_at timestamptz not null default now(),
  status text not null default 'committed' check (status in ('committed', 'undone')),
  counts jsonb not null default '{}'
);

-- ---------- bookings (FR-010..FR-034) ----------

create table bookings (
  id uuid primary key default gen_random_uuid(),
  vt_ref text,                          -- optional: created in Vuetrip after the booking exists (FR-011)
  extra_vt_refs text[] not null default '{}',
  route_id uuid not null references routes (id),
  trip_code text,
  trip_description text,
  trip_start_date date not null,
  status booking_status not null default 'active',
  sales_agent_id uuid not null references app_users (id),
  ops_owner_id uuid references app_users (id),
  travel_agent_name text,
  special_requests text,
  client_expectations text,
  may_contact text not null default 'unrecorded' check (may_contact in ('yes', 'no', 'unrecorded')),
  manila_followup text,                 -- FR-053: counts as outstanding while it has text

  date_booked date,
  welcome_letter_sent date,
  deposit_paid date,
  paid_in_full date,
  pack_mailed date,
  app_pdf_sent date,
  date_leaving_aus date,
  accommodation_requested date,

  price_pp numeric(10, 2) check (price_pp >= 0),
  discount_pp numeric(10, 2) check (discount_pp >= 0),
  net_price_pp numeric(10, 2) generated always as (price_pp - coalesce(discount_pp, 0)) stored, -- FR-031
  margin_before_dis numeric(6, 2) check (margin_before_dis between -100 and 100),
  margin_after_dis numeric(6, 2) check (margin_after_dis between -100 and 100),
  margin_at_confirmation numeric(6, 2) check (margin_at_confirmation between -100 and 100),
  margin_at_booked numeric(6, 2) check (margin_at_booked between -100 and 100),

  group_trip_id uuid references group_trips (id) on delete set null,
  date_entered_in_group date,
  same_hotels_as text,                  -- FR-071: free reference, often a VT ref not yet in the tool
  legacy jsonb not null default '{}',   -- FR-096: source values with no field yet
  import_batch_id uuid references import_batches (id),

  created_by uuid default auth.uid() references app_users (id),
  created_at timestamptz not null default now(),
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now()
);

create unique index bookings_vt_ref_key on bookings (lower(btrim(vt_ref))) where vt_ref is not null;
create index bookings_trip_start_idx on bookings (trip_start_date);
create index bookings_batch_idx on bookings (import_batch_id) where import_batch_id is not null;

create table travellers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  first_name text not null,
  surname text not null,
  is_lead boolean not null default false,
  room_type room_type,
  dietary_medical text,
  bike_height text,
  travelling_with uuid references travellers (id) on delete set null,
  position int not null default 0
);
create index travellers_booking_idx on travellers (booking_id);

create table checklist_items (
  booking_id uuid not null references bookings (id) on delete cascade,
  item checklist_item not null,
  status checklist_status not null default 'not_done',
  note text,
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now(),
  primary key (booking_id, item)
);

create table notes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  category note_category not null default 'general',
  body text not null check (length(btrim(body)) > 0),
  author_id uuid default auth.uid() references app_users (id),
  created_at timestamptz not null default now()
);
create index notes_booking_idx on notes (booking_id, created_at desc);

-- Ops log (FR-051) and Manila contact log (FR-061) share one shape.
create table log_entries (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  kind log_kind not null,
  entry_date date not null default current_date,
  type text check (type in ('insurance_address', 'addon_followup', 'other')),
  body text not null check (length(btrim(body)) > 0),
  author_id uuid default auth.uid() references app_users (id),
  created_at timestamptz not null default now(),
  check (kind = 'manila' or type is null)
);
create index log_entries_booking_idx on log_entries (booking_id, entry_date desc);

create table addons (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  state addon_state not null default 'requested',
  requested_on date default current_date,
  requested_by uuid default auth.uid() references app_users (id),
  confirmed_on date,
  confirmed_by uuid references app_users (id),
  note text
);
create index addons_booking_idx on addons (booking_id);

-- ---------- history and audit (FR-100, FR-101) ----------

create table change_history (
  id bigint generated always as identity primary key,
  booking_id uuid,                      -- no FK: history must outlive a deleted booking
  table_name text not null,
  row_id text,
  action text not null,
  field text,
  old_value text,
  new_value text,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index change_history_booking_idx on change_history (booking_id, changed_at desc);

create table audit_events (
  id bigint generated always as identity primary key,
  event_type text not null,
  actor_id uuid,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);

create function log_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  k text;
  bid uuid := (case when tg_table_name = 'bookings' then r ->> 'id' else r ->> 'booking_id' end)::uuid;
  rid text := coalesce(r ->> 'id', concat_ws('/', r ->> 'booking_id', r ->> 'item'));
begin
  if tg_op = 'INSERT' and tg_table_name = 'checklist_items' then
    return null;                        -- the four empty items are noise; changes to them are logged
  end if;
  if tg_op = 'UPDATE' then
    for k in select key from jsonb_each(n) loop
      if k not in ('updated_at', 'updated_by') and n -> k is distinct from o -> k then
        insert into change_history (booking_id, table_name, row_id, action, field, old_value, new_value, changed_by)
        values (bid, tg_table_name, rid, 'update', k, o ->> k, n ->> k, auth.uid());
      end if;
    end loop;
  else
    insert into change_history (booking_id, table_name, row_id, action, old_value, new_value, changed_by)
    values (bid, tg_table_name, rid, lower(tg_op), o::text, n::text, auth.uid());
  end if;
  return null;
end $$;

create trigger log_bookings after insert or update or delete on bookings for each row execute function log_changes();
create trigger log_travellers after insert or update or delete on travellers for each row execute function log_changes();
create trigger log_checklist after insert or update or delete on checklist_items for each row execute function log_changes();
create trigger log_addons after insert or update or delete on addons for each row execute function log_changes();

create function touch_row() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

create trigger touch_bookings before update on bookings for each row execute function touch_row();
create trigger touch_checklist before update on checklist_items for each row execute function touch_row();

create function create_checklist() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into checklist_items (booking_id, item)
  select new.id, unnest(enum_range(null::checklist_item));
  return new;
end $$;

create trigger bookings_create_checklist after insert on bookings for each row execute function create_checklist();

create function audit_user_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role or new.active is distinct from old.active then
    insert into audit_events (event_type, actor_id, detail)
    values ('user_change', auth.uid(), jsonb_build_object('user', new.email,
            'role_from', old.role, 'role_to', new.role, 'active_from', old.active, 'active_to', new.active));
  end if;
  return new;
end $$;

create trigger audit_app_users after update on app_users for each row execute function audit_user_change();

create function log_event(p_type text, p_detail jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into audit_events (event_type, actor_id, detail)
  select p_type, auth.uid(), coalesce(p_detail, '{}') where can('bookings.read')
$$;
