-- Walk destination on bookings and tasks; a bulletin becomes a titled notice that holds many dated lines.
alter table bookings add column destination text not null default 'camino' check (destination in ('camino', 'uk', 'au', 'nz', 'alps'));
alter table tasks add column destination text not null default 'camino' check (destination in ('camino', 'uk', 'au', 'nz', 'alps'));

create table bulletins (
  id uuid primary key default gen_random_uuid(),
  destination text not null default 'camino' check (destination in ('camino', 'uk', 'au', 'nz', 'alps')),
  title text not null check (length(trim(title)) > 0 and length(title) <= 200),
  created_by uuid references app_users (id),
  created_at timestamptz not null default now(),
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now()
);
create trigger touch_bulletins before update on bulletins for each row execute function touch_row();

alter table bulletin_posts rename to bulletin_lines;
alter table bulletin_lines add column bulletin_id uuid references bulletins (id) on delete cascade;
with b as (insert into bulletins (title) values ('Camino Reminders 2027') returning id)
  update bulletin_lines set bulletin_id = (select id from b);
alter table bulletin_lines alter column bulletin_id set not null;
create index bulletin_lines_bulletin_idx on bulletin_lines (bulletin_id, start_date);

create or replace function audit_bulletin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_events (event_type, actor_id, detail)
  values ((case tg_table_name when 'bulletins' then 'bulletin_notice_' else 'bulletin_' end) || lower(tg_op), auth.uid(),
    jsonb_build_object('before', case when tg_op <> 'INSERT' then to_jsonb(old) end, 'after', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
create trigger audit_bulletins after insert or update or delete on bulletins for each row execute function audit_bulletin();

alter table bulletins enable row level security;
create policy bulletins_read on bulletins for select using (can('bookings.read'));
create policy bulletins_insert on bulletins for insert with check (can('bookings.write'));
create policy bulletins_update on bulletins for update using (can('bookings.write')) with check (can('bookings.write'));
create policy bulletins_delete on bulletins for delete using (can('bookings.write'));
revoke all on bulletins from anon;
revoke truncate on bulletins from authenticated;
