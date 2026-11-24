-- Client issue log, destination bulletin board, task tracking (specs/003).
create type complaint_channel as enum ('phone', 'email', 'in_person');
create type bulletin_type as enum ('blackout', 'avoid', 'book_early', 'info');
create type task_status as enum ('og', 'done', 'problem');   -- OD (overdue) is derived from due_date, never stored

create table complaints (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  client_name text not null check (length(trim(client_name)) > 0),
  contact_date date not null,
  channel complaint_channel not null,
  summary text not null check (length(trim(summary)) > 0 and length(summary) <= 4000),
  resolved_date date,
  handled_by uuid not null references app_users (id),
  created_by uuid references app_users (id),
  created_at timestamptz not null default now(),
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now(),
  check (resolved_date is null or resolved_date >= contact_date)
);
create index complaints_booking_idx on complaints (booking_id);
create index complaints_open_idx on complaints (contact_date desc) where resolved_date is null;

create table bulletin_posts (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  place text not null check (length(trim(place)) > 0),
  message text not null check (length(trim(message)) > 0 and length(message) <= 2000),
  route_label text not null default 'All Camino routes',
  kind bulletin_type not null default 'info',
  created_by uuid references app_users (id),
  created_at timestamptz not null default now(),
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index bulletin_dates_idx on bulletin_posts (end_date, start_date);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  priority smallint not null default 3 check (priority between 1 and 4),
  assigned_by uuid not null references app_users (id),
  assigned_to uuid not null references app_users (id),
  task text not null check (length(trim(task)) > 0 and length(task) <= 2000),
  due_date date not null,
  status task_status not null default 'og',
  notes text,
  created_at timestamptz not null default now(),
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now()
);
create index tasks_assignee_idx on tasks (assigned_to, status, due_date);

create trigger touch_complaints before update on complaints for each row execute function touch_row();
create trigger touch_bulletin before update on bulletin_posts for each row execute function touch_row();
create trigger touch_tasks before update on tasks for each row execute function touch_row();

-- Anyone on staff may edit the board, so every change and delete is recorded in the audit log.
create function audit_bulletin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_events (event_type, actor_id, detail)
  values ('bulletin_' || lower(tg_op), auth.uid(), jsonb_build_object('before', case when tg_op <> 'INSERT' then to_jsonb(old) end, 'after', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
create trigger audit_bulletin after insert or update or delete on bulletin_posts for each row execute function audit_bulletin();

alter table complaints enable row level security;
alter table bulletin_posts enable row level security;
alter table tasks enable row level security;

create policy complaints_read on complaints for select using (can('bookings.read'));
create policy complaints_insert on complaints for insert with check (can('bookings.write'));
create policy complaints_update on complaints for update using (can('bookings.write')) with check (can('bookings.write'));
create policy complaints_delete on complaints for delete using (can('admin.delete'));

create policy bulletin_read on bulletin_posts for select using (can('bookings.read'));
create policy bulletin_insert on bulletin_posts for insert with check (can('bookings.write'));
create policy bulletin_update on bulletin_posts for update using (can('bookings.write')) with check (can('bookings.write'));
create policy bulletin_delete on bulletin_posts for delete using (can('bookings.write'));

create policy tasks_read on tasks for select using (can('bookings.read'));
create policy tasks_insert on tasks for insert with check (can('bookings.write'));
create policy tasks_update on tasks for update using (can('bookings.write')) with check (can('bookings.write'));
create policy tasks_delete on tasks for delete using (can('admin.delete') or assigned_by = auth.uid());

revoke all on complaints, bulletin_posts, tasks from anon;
revoke truncate on complaints, bulletin_posts, tasks from authenticated;

-- Sample bulletin entries supplied by the team (season 2027).
insert into bulletin_posts (start_date, end_date, place, message, route_label, kind) values
 ('2027-01-01','2027-05-16','Monforte de Lemos','Parador Monforte closed for renovations','Camino Francés','blackout'),
 ('2027-03-28','2027-03-28','Spain (all routes)','Easter Sunday','All Camino routes','info'),
 ('2027-05-21','2027-05-21','Bilbao','European Football Final','Camino del Norte','blackout'),
 ('2027-05-22','2027-05-25','Aubrac Plateau','Transhumance Festival (Le Puy)','Le Puy','book_early'),
 ('2027-06-18','2027-06-20','Santiago de Compostela','O Son do Camiño Music Festival','All Camino routes','info'),
 ('2027-07-03','2027-07-12','Burgos','Festival/Event','Camino Francés','avoid'),
 ('2027-07-06','2027-07-14','Pamplona','Running of the Bulls','Camino Francés','blackout'),
 ('2027-07-09','2027-07-11','Caldas de Reis','Music Festival','Camino Portugués','info'),
 ('2027-07-20','2027-07-31','Santiago','Feast of Saint James (25 July)','All Camino routes','blackout'),
 ('2027-09-18','2027-09-25','Logroño','Rioja Wine Harvest Festival','Camino Francés','avoid'),
 ('2027-09-21','2027-09-28','Pontevedra','Triathlon - fully booked','Camino Portugués','avoid'),
 ('2027-10-07','2027-10-09','Vigo','Frozen Products Congress','Camino Portugués Coastal','info'),
 ('2027-10-07','2027-10-11','Santiago de Compostela','Medical Congress','All Camino routes','info');
