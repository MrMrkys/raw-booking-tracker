-- Permission checks in row-level security run once per statement, not once per row (8 Dec 2026).
-- can() is SECURITY DEFINER with a fixed search_path, so Postgres cannot inline it: called bare in a policy it ran for
-- every row read (about 9,000 times for the bookings list). Wrapped as (select can(...)) it becomes an InitPlan,
-- evaluated once. Same predicates, roles and tables. The bookings read went from 1,626 ms to 49 ms when measured.
do $$
declare
  p record;
  pat constant text := 'can\(''([^'']+)''::text\)';
  rep constant text := '(select can(''\1''::text))';
  sql text;
begin
  for p in select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    sql := format('alter policy %I on public.%I', p.policyname, p.tablename);
    if p.qual is not null then sql := sql || format(' using (%s)', regexp_replace(p.qual, pat, rep, 'g')); end if;
    if p.with_check is not null then sql := sql || format(' with check (%s)', regexp_replace(p.with_check, pat, rep, 'g')); end if;
    if p.qual is not null or p.with_check is not null then execute sql; end if;
  end loop;
end $$;
