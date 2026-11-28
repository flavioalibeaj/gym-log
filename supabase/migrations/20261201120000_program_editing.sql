-- Phase 4: program and split editing.
--
-- - reorder_* RPCs: rewrite positions in one transaction. The (parent, position)
--   unique constraints are deferred, so swapping two rows is fine here, but
--   would fail as two separate API requests.
-- - set_program_schedule: change schedule mode + weekdays with the same
--   validation as start_program.
-- - programs delete policy: the active program can't be deleted.
--
-- All SECURITY INVOKER: RLS applies to every read and write. Workout logs are
-- never touched (they are snapshots; FKs to programs are ON DELETE SET NULL).

-- ---------------------------------------------------------------------------
-- Internal: p_ids must be exactly p_expected (same ids, no duplicates, no nulls).
-- ---------------------------------------------------------------------------
create or replace function private.assert_same_ids(p_ids uuid[], p_expected uuid[])
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_ids is null
     or exists (select 1 from unnest(p_ids) x where x is null)
     or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x)
     or cardinality(p_ids) <> cardinality(coalesce(p_expected, '{}'::uuid[]))
     or exists (select 1 from unnest(p_ids) x where not (x = any (coalesce(p_expected, '{}'::uuid[]))))
  then
    raise exception 'The new order must list every item exactly once' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function private.assert_same_ids(uuid[], uuid[]) from public, anon;
grant execute on function private.assert_same_ids(uuid[], uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- reorder_program_exercises: positions follow p_ids (0-based).
-- ---------------------------------------------------------------------------
create or replace function public.reorder_program_exercises(p_program_day_id uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  perform 1
  from public.program_days d
  join public.programs p on p.id = d.program_id
  where d.id = p_program_day_id and p.user_id = v_uid
  for update of d;

  if not found then
    raise exception 'Program day not found' using errcode = 'P0002';
  end if;

  perform private.assert_same_ids(
    p_ids,
    (select array_agg(pe.id) from public.program_exercises pe where pe.program_day_id = p_program_day_id)
  );

  update public.program_exercises pe
  set position = o.ord - 1
  from unnest(p_ids) with ordinality as o (id, ord)
  where pe.id = o.id and pe.position is distinct from o.ord - 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- reorder_program_days
-- ---------------------------------------------------------------------------
create or replace function public.reorder_program_days(p_program_id uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  perform 1
  from public.programs p
  where p.id = p_program_id and p.user_id = v_uid
  for update;

  if not found then
    raise exception 'Program not found' using errcode = 'P0002';
  end if;

  perform private.assert_same_ids(
    p_ids,
    (select array_agg(pd.id) from public.program_days pd where pd.program_id = p_program_id)
  );

  update public.program_days pd
  set position = o.ord - 1
  from unnest(p_ids) with ordinality as o (id, ord)
  where pd.id = o.id and pd.position is distinct from o.ord - 1;

  update public.programs set updated_at = now() where id = p_program_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- reorder_template_exercises: own templates only (premade rows can't change).
-- ---------------------------------------------------------------------------
create or replace function public.reorder_template_exercises(p_template_day_id uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  perform 1
  from public.template_days d
  join public.split_templates t on t.id = d.template_id
  where d.id = p_template_day_id and t.user_id = v_uid
  for update of d;

  if not found then
    raise exception 'Split day not found' using errcode = 'P0002';
  end if;

  perform private.assert_same_ids(
    p_ids,
    (select array_agg(te.id) from public.template_exercises te where te.template_day_id = p_template_day_id)
  );

  update public.template_exercises te
  set position = o.ord - 1
  from unnest(p_ids) with ordinality as o (id, ord)
  where te.id = o.id and te.position is distinct from o.ord - 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- reorder_template_days
-- ---------------------------------------------------------------------------
create or replace function public.reorder_template_days(p_template_id uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  perform 1
  from public.split_templates t
  where t.id = p_template_id and t.user_id = v_uid
  for update;

  if not found then
    raise exception 'Split not found' using errcode = 'P0002';
  end if;

  perform private.assert_same_ids(
    p_ids,
    (select array_agg(td.id) from public.template_days td where td.template_id = p_template_id)
  );

  update public.template_days td
  set position = o.ord - 1
  from unnest(p_ids) with ordinality as o (id, ord)
  where td.id = o.id and td.position is distinct from o.ord - 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_program_schedule: schedule mode + one weekday (or null) per day, in day
-- position order. Same rules as start_program; in fixed mode each weekday is
-- used at most once.
-- ---------------------------------------------------------------------------
create or replace function public.set_program_schedule(
  p_program_id uuid,
  p_schedule_mode public.schedule_mode,
  p_weekdays integer[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day_count integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  perform 1
  from public.programs p
  where p.id = p_program_id and p.user_id = v_uid
  for update;

  if not found then
    raise exception 'Program not found' using errcode = 'P0002';
  end if;

  select count(*) into v_day_count
  from public.program_days pd
  where pd.program_id = p_program_id;

  if coalesce(array_length(p_weekdays, 1), 0) <> v_day_count then
    raise exception 'Expected % weekdays, got %', v_day_count, coalesce(array_length(p_weekdays, 1), 0)
      using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_weekdays) w where w is not null and (w < 0 or w > 6)) then
    raise exception 'Weekdays must be between 0 and 6' using errcode = '22023';
  end if;
  if p_schedule_mode = 'fixed_weekdays' and exists (
    select 1 from unnest(p_weekdays) w where w is not null group by w having count(*) > 1
  ) then
    raise exception 'Each weekday can only be used once' using errcode = '22023';
  end if;

  update public.program_days pd
  set weekday = w.weekday
  from (
    select d.id, row_number() over (order by d.position) as rn
    from public.program_days d
    where d.program_id = p_program_id
  ) as r
  join unnest(p_weekdays) with ordinality as w (weekday, ord) on w.ord = r.rn
  where pd.id = r.id and pd.weekday is distinct from w.weekday;

  update public.programs
  set schedule_mode = p_schedule_mode, updated_at = now()
  where id = p_program_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- programs: split "write own" so DELETE can't remove the active program.
-- (Account deletion cascades from auth.users, which RLS doesn't apply to.)
-- ---------------------------------------------------------------------------
drop policy "programs: write own" on public.programs;

create policy "programs: insert own"
  on public.programs for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      template_id is null
      or exists (
        select 1 from public.split_templates t
        where t.id = programs.template_id
          and (t.user_id is null or t.user_id = (select auth.uid()))
      )
    )
  );

create policy "programs: update own"
  on public.programs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      template_id is null
      or exists (
        select 1 from public.split_templates t
        where t.id = programs.template_id
          and (t.user_id is null or t.user_id = (select auth.uid()))
      )
    )
  );

create policy "programs: delete own inactive"
  on public.programs for delete to authenticated
  using (user_id = (select auth.uid()) and status <> 'active');

-- ---------------------------------------------------------------------------
-- Grants: authenticated users only.
-- ---------------------------------------------------------------------------
revoke execute on function public.reorder_program_exercises(uuid, uuid[]) from public, anon;
revoke execute on function public.reorder_program_days(uuid, uuid[]) from public, anon;
revoke execute on function public.reorder_template_exercises(uuid, uuid[]) from public, anon;
revoke execute on function public.reorder_template_days(uuid, uuid[]) from public, anon;
revoke execute on function public.set_program_schedule(uuid, public.schedule_mode, integer[]) from public, anon;

grant execute on function public.reorder_program_exercises(uuid, uuid[]) to authenticated, service_role;
grant execute on function public.reorder_program_days(uuid, uuid[]) to authenticated, service_role;
grant execute on function public.reorder_template_exercises(uuid, uuid[]) to authenticated, service_role;
grant execute on function public.reorder_template_days(uuid, uuid[]) to authenticated, service_role;
grant execute on function public.set_program_schedule(uuid, public.schedule_mode, integer[]) to authenticated, service_role;
