-- Triage gets a real status: notes no longer close an issue. Spec: docs/superpowers/specs/2026-12-11-cs-desk-tracking-design.md
-- Issues already resolved stay resolved, with no name or date because none was kept.
alter table cs_triage alter column open drop expression;
alter table cs_triage alter column open set default true, alter column open set not null,
  add column resolved_on date, add column resolved_by text;
grant update (open) on cs_triage to authenticated;   -- who and when are stamped below, never written by staff

create function cs_triage_state() returns trigger language plpgsql security definer set search_path = public as $$
declare was_open boolean := true;
begin
  if tg_op = 'UPDATE' then was_open := old.open; end if;
  if cs_uploading() then new.open := length(trim(coalesce(new.resolution, ''))) = 0; end if;   -- in the sheet, a resolution means resolved
  if new.open then
    new.resolved_on := null; new.resolved_by := null;
  elsif was_open and not cs_uploading() then
    new.resolved_on := (now() at time zone 'Asia/Manila')::date;
    new.resolved_by := coalesce((select display_name from app_users where id = auth.uid()), 'Unknown');
  end if;
  return new;
end $$;
revoke execute on function cs_triage_state() from public, anon, authenticated;
create trigger state before insert or update on cs_triage for each row execute function cs_triage_state();

-- An unset setting reads as null, so "not uploading" was never true: edits were not stamped, and an upload could overwrite them.
create or replace function cs_uploading() returns boolean language sql stable set search_path = public as $$ select coalesce(current_setting('app.cs_upload', true), '') = 'on' $$;

-- Mark the sheet rows people have already edited (the audit trail has them), so the next upload leaves them alone.
do $$ declare t text; begin
  foreach t in array array['cs_list', 'cs_log', 'cs_triage', 'cs_work'] loop
    execute format('update %I set edited_at = now() where source_key is not null and edited_at is null and id in (
      select (detail -> ''after'' ->> ''id'')::uuid from audit_events where event_type = %L)', t, t || '_update');
  end loop;
end $$;
