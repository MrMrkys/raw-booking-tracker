-- Lets `npm run cs:import` save the CS tracker with the service key, which has no signed-in user. Otherwise the same as 0027.
create or replace function cs_upload(p_rows jsonb, p_save boolean) returns jsonb
language plpgsql security definer set search_path = public set statement_timeout = '60s' as $$
declare t text; cols text; tcols text; ecols text; res jsonb := '{}'; one jsonb;
begin
  if current_setting('role', true) is distinct from 'service_role' and not can('cs.manage') then raise exception 'You do not have permission to do this'; end if;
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
grant execute on function cs_upload(jsonb, boolean) to service_role;
