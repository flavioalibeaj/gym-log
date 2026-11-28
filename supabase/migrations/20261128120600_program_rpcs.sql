-- Phase 0: program RPCs. Each runs in a single transaction.
--
-- All are SECURITY INVOKER, so RLS still applies to every read and write:
-- a user can only copy templates they can see and only touch their own programs.
-- Workout logs are never modified here.

-- ---------------------------------------------------------------------------
-- Internal: copy a template's days + exercises into a program.
-- p_weekdays[i] is the weekday for the i-th template day (ordered by position);
-- null array = use the template's default weekdays.
-- ---------------------------------------------------------------------------
create or replace function private.copy_template_days(
  p_template_id uuid,
  p_program_id uuid,
  p_weekdays integer[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d record;
  v_new_day_id uuid;
  i integer := 0;
begin
  for d in
    select td.id, td.position, td.name, td.default_weekday
    from public.template_days td
    where td.template_id = p_template_id
    order by td.position
  loop
    i := i + 1;

    insert into public.program_days (program_id, position, name, weekday)
    values (
      p_program_id,
      d.position,
      d.name,
      case when p_weekdays is null then d.default_weekday else p_weekdays[i] end
    )
    returning id into v_new_day_id;

    insert into public.program_exercises (
      program_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds, set_progression
    )
    select v_new_day_id, te.exercise_id, te.position, te.sets, te.rep_min, te.rep_max,
           te.rest_seconds, te.set_progression
    from public.template_exercises te
    where te.template_day_id = d.id;
  end loop;
end;
$$;

revoke execute on function private.copy_template_days(uuid, uuid, integer[]) from public, anon;
grant execute on function private.copy_template_days(uuid, uuid, integer[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- start_program: copy a template into a new ACTIVE program.
-- Any current active program is marked completed (the app asks first).
-- ---------------------------------------------------------------------------
create or replace function public.start_program(
  p_template_id uuid,
  p_schedule_mode public.schedule_mode,
  p_total_weeks integer,
  p_start_date date,
  p_weekdays integer[] default null,
  p_name text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_template_name text;
  v_day_count integer;
  v_program_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select t.name into v_template_name
  from public.split_templates t
  where t.id = p_template_id;

  if not found then
    raise exception 'Template not found' using errcode = 'P0002';
  end if;

  select count(*) into v_day_count
  from public.template_days td
  where td.template_id = p_template_id;

  if v_day_count = 0 then
    raise exception 'Template has no days' using errcode = '22023';
  end if;

  if p_weekdays is not null then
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
  end if;

  update public.programs
  set status = 'completed'
  where user_id = v_uid and status = 'active';

  insert into public.programs (user_id, template_id, name, status, schedule_mode, total_weeks, start_date)
  values (
    v_uid,
    p_template_id,
    left(coalesce(nullif(btrim(p_name), ''), v_template_name), 100),
    'active',
    p_schedule_mode,
    p_total_weeks,
    coalesce(p_start_date, current_date)
  )
  returning id into v_program_id;

  perform private.copy_template_days(p_template_id, v_program_id, p_weekdays);

  return v_program_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- revert_program: replace the program's days + exercises with a fresh copy of
-- its template. Weekdays are kept by day order where a day existed.
-- Past workouts keep their snapshots (program_day_id becomes null).
-- ---------------------------------------------------------------------------
create or replace function public.revert_program(p_program_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_template_id uuid;
  v_old integer[];
  v_defaults integer[];
  v_weekdays integer[] := '{}'::integer[];
  v_old_count integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select p.template_id into v_template_id
  from public.programs p
  where p.id = p_program_id and p.user_id = v_uid
  for update;

  if not found then
    raise exception 'Program not found' using errcode = 'P0002';
  end if;

  if v_template_id is null or not exists (
    select 1 from public.split_templates t where t.id = v_template_id
  ) then
    raise exception 'Program has no template to revert to' using errcode = '22023';
  end if;

  select array_agg(td.default_weekday order by td.position) into v_defaults
  from public.template_days td
  where td.template_id = v_template_id;

  if v_defaults is null then
    raise exception 'Template has no days' using errcode = '22023';
  end if;

  select array_agg(pd.weekday order by pd.position), count(*) into v_old, v_old_count
  from public.program_days pd
  where pd.program_id = p_program_id;

  for i in 1 .. array_length(v_defaults, 1) loop
    v_weekdays[i] := case when i <= v_old_count then v_old[i] else v_defaults[i] end;
  end loop;

  delete from public.program_days where program_id = p_program_id;

  perform private.copy_template_days(v_template_id, p_program_id, v_weekdays);

  update public.programs set updated_at = now() where id = p_program_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- duplicate_program: deep copy as a SAVED program.
-- ---------------------------------------------------------------------------
create or replace function public.duplicate_program(p_program_id uuid, p_name text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_src public.programs%rowtype;
  v_new_id uuid;
  v_new_day_id uuid;
  d record;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_src
  from public.programs p
  where p.id = p_program_id and p.user_id = v_uid;

  if not found then
    raise exception 'Program not found' using errcode = 'P0002';
  end if;

  insert into public.programs (user_id, template_id, name, status, schedule_mode, total_weeks, start_date, notes)
  values (
    v_uid,
    v_src.template_id,
    left(coalesce(nullif(btrim(p_name), ''), v_src.name || ' (copy)'), 100),
    'saved',
    v_src.schedule_mode,
    v_src.total_weeks,
    v_src.start_date,
    v_src.notes
  )
  returning id into v_new_id;

  for d in
    select pd.id, pd.position, pd.name, pd.weekday
    from public.program_days pd
    where pd.program_id = p_program_id
    order by pd.position
  loop
    insert into public.program_days (program_id, position, name, weekday)
    values (v_new_id, d.position, d.name, d.weekday)
    returning id into v_new_day_id;

    insert into public.program_exercises (
      program_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds, set_progression
    )
    select v_new_day_id, pe.exercise_id, pe.position, pe.sets, pe.rep_min, pe.rep_max,
           pe.rest_seconds, pe.set_progression
    from public.program_exercises pe
    where pe.program_day_id = d.id;
  end loop;

  return v_new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- activate_program: complete the current active program, activate this one.
-- start_date defaults to today so "week X of Y" restarts.
-- ---------------------------------------------------------------------------
create or replace function public.activate_program(p_program_id uuid, p_start_date date default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_status public.program_status;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select p.status into v_status
  from public.programs p
  where p.id = p_program_id and p.user_id = v_uid
  for update;

  if not found then
    raise exception 'Program not found' using errcode = 'P0002';
  end if;

  if v_status = 'active' then
    return;
  end if;

  -- Order matters for the one-active-program unique index.
  update public.programs
  set status = 'completed'
  where user_id = v_uid and status = 'active';

  update public.programs
  set status = 'active', start_date = coalesce(p_start_date, current_date)
  where id = p_program_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: authenticated users only.
-- ---------------------------------------------------------------------------
revoke execute on function public.start_program(uuid, public.schedule_mode, integer, date, integer[], text) from public, anon;
revoke execute on function public.revert_program(uuid) from public, anon;
revoke execute on function public.duplicate_program(uuid, text) from public, anon;
revoke execute on function public.activate_program(uuid, date) from public, anon;

grant execute on function public.start_program(uuid, public.schedule_mode, integer, date, integer[], text) to authenticated, service_role;
grant execute on function public.revert_program(uuid) to authenticated, service_role;
grant execute on function public.duplicate_program(uuid, text) to authenticated, service_role;
grant execute on function public.activate_program(uuid, date) to authenticated, service_role;
