-- CS desk, step 1. Spec: docs/superpowers/specs/2026-12-10-cs-desk-design.md
insert into role_permissions (role, permission) values ('cs', 'cs.desk'), ('admin', 'cs.desk'), ('admin', 'cs.manage');

create table cs_messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome', 'thanks', 'other')),
  type text check (length(type) <= 100),                 -- what an 'other' message was, e.g. Weather advisory
  state text not null check (state in ('sent', 'skipped')),
  reason text check (length(reason) <= 500),
  booking_id uuid references bookings (id) on delete set null,
  traveller_id uuid references travellers (id) on delete set null,
  client_name text not null check (length(trim(client_name)) > 0),   -- copied, so the record outlives the booking
  destination text check (destination in ('camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp')),
  message_date date not null,
  reply text check (length(reply) <= 5000),
  done_by uuid not null default auth.uid() references app_users (id),
  done_at timestamptz not null default now(),
  unique (traveller_id, kind),                           -- two clicks make one row; nulls do not clash
  check (state = 'sent' or length(trim(coalesce(reason, ''))) > 0),
  check (kind <> 'other' or (length(trim(coalesce(type, ''))) > 0 and traveller_id is null))
);
create index cs_messages_done_idx on cs_messages (done_at desc);
create index cs_messages_booking_idx on cs_messages (booking_id);

create table cs_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome', 'thanks', 'recommendation', 'other')),
  name text not null check (length(trim(name)) > 0),
  codes text[] not null default '{}',                    -- trip-code prefixes, e.g. {JPK}
  words text[] not null default '{}',                    -- words in the trip's description, e.g. {queen charlotte}
  route text, town text,                                 -- recommendations only
  subject text, body text not null check (length(trim(body)) > 0),
  active boolean not null default true
);

-- The one place that decides what is due. Runs as the caller, so row-level security applies.
-- A traveller with no first name and no surname is not listed: there is no client to write to.
create function cs_due(p_to date) returns table (kind text, due date, booking_id uuid, traveller_id uuid,
  first_name text, surname text, destination text, trip_code text, about text)
language sql stable security invoker set search_path = public as $$
  select k.kind, k.due, b.id, t.id, t.first_name, t.surname, b.destination, b.trip_code,
         concat_ws(' ', b.trip_description, b.opportunity_name)
  from bookings b
  join travellers t on t.booking_id = b.id
  cross join lateral (values ('welcome', b.trip_start_date), ('thanks', b.trip_end_date)) as k (kind, due)
  where b.status = 'won' and k.due <= p_to
    and length(trim(coalesce(t.first_name, '') || coalesce(t.surname, ''))) > 0
    and not exists (select 1 from cs_messages m where m.traveller_id = t.id and m.kind = k.kind)
$$;
revoke execute on function cs_due(date) from public, anon;
grant execute on function cs_due(date) to authenticated;

create function audit_cs_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_events (event_type, actor_id, detail)
  values ('cs_message_' || lower(tg_op), auth.uid(), jsonb_build_object(
    'before', case when tg_op <> 'INSERT' then to_jsonb(old) end,
    'after', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
revoke execute on function audit_cs_message() from public, anon, authenticated;
create trigger audit_cs_message after insert or update or delete on cs_messages
  for each row execute function audit_cs_message();

alter table cs_messages enable row level security;
alter table cs_templates enable row level security;
create policy cs_messages_read on cs_messages for select using ((select can('bookings.read')));
create policy cs_messages_insert on cs_messages for insert with check ((select can('cs.desk')) and done_by = auth.uid() and done_at = now());  -- now() is the column default in the same transaction
create policy cs_messages_update on cs_messages for update using ((select can('cs.desk'))) with check ((select can('cs.desk')));
create policy cs_messages_delete on cs_messages for delete using ((select can('cs.desk')));
create policy cs_templates_read on cs_templates for select using ((select can('cs.desk')));
create policy cs_templates_write on cs_templates for all using ((select can('cs.manage'))) with check ((select can('cs.manage')));
revoke all on cs_messages, cs_templates from anon;
revoke truncate on cs_messages, cs_templates from authenticated;
-- Only the reply can be edited; who signed and when never change.
revoke update on cs_messages from authenticated;
grant update (reply) on cs_messages to authenticated;
-- Explicit grants, so nothing depends on Supabase's automatic ones.
grant select, insert, delete on cs_messages to authenticated;
grant select, insert, update, delete on cs_templates to authenticated;
grant all on cs_messages, cs_templates to service_role;
