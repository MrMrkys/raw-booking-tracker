-- Issues carry their walk destination (copied from the booking, never typed), handler is one of three named people,
-- and any staff member may delete an issue (every deletion is audited).
alter table complaints add column destination text not null default 'camino' check (destination in ('camino', 'uk', 'au', 'nz', 'alps'));
update complaints c set destination = b.destination from bookings b where b.id = c.booking_id;
create index complaints_destination_idx on complaints (destination, contact_date desc);

create function set_complaint_destination() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select destination into new.destination from bookings where id = new.booking_id;
  return new;
end $$;
create trigger complaint_destination before insert or update of booking_id on complaints for each row execute function set_complaint_destination();

alter table complaints drop column handled_by;
alter table complaints add column handled_by text check (handled_by in ('German', 'Adrian', 'Daniel'));

drop policy complaints_delete on complaints;
create policy complaints_delete on complaints for delete using (can('bookings.write'));

create function audit_complaint_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_events (event_type, actor_id, detail) values ('complaint_delete', auth.uid(), jsonb_build_object('before', to_jsonb(old)));
  return null;
end $$;
create trigger audit_complaint_delete after delete on complaints for each row execute function audit_complaint_delete();
