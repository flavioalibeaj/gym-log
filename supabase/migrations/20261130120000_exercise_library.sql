-- Phase 3: exercise library helpers.
--
-- - delete_custom_exercise: hard-deletes an unused custom exercise, archives
--   one that is referenced anywhere (history and programs stay intact).
-- - recent_exercises: the caller's most recently logged exercises.
-- - A trigger that locks tracking_type once an exercise has been logged, so
--   old sets keep their meaning.
--
-- All SECURITY INVOKER: RLS applies to every read and write.

-- ---------------------------------------------------------------------------
-- Internal: is this exercise referenced by a template, program or workout?
-- Under RLS a custom exercise can only be referenced by its owner's rows
-- (WITH CHECK uses private.can_use_exercise), so invoker rights see them all.
-- ---------------------------------------------------------------------------
create or replace function private.exercise_in_use(p_exercise_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
           select 1 from public.workout_exercises we
           where we.exercise_id = p_exercise_id or we.swapped_from_exercise_id = p_exercise_id
         )
      or exists (select 1 from public.program_exercises pe where pe.exercise_id = p_exercise_id)
      or exists (select 1 from public.template_exercises te where te.exercise_id = p_exercise_id);
$$;

revoke execute on function private.exercise_in_use(uuid) from public, anon;
grant execute on function private.exercise_in_use(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- delete_custom_exercise: 'deleted' or 'archived'.
-- Only the caller's own custom exercises; premade rows can't be touched.
-- ---------------------------------------------------------------------------
create or replace function public.delete_custom_exercise(p_exercise_id uuid)
returns text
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
  from public.exercises e
  where e.id = p_exercise_id and e.user_id = v_uid;

  if not found then
    raise exception 'Exercise not found' using errcode = 'P0002';
  end if;

  if private.exercise_in_use(p_exercise_id) then
    update public.exercises
    set archived_at = coalesce(archived_at, now())
    where id = p_exercise_id;
    return 'archived';
  end if;

  delete from public.exercises where id = p_exercise_id;
  return 'deleted';
end;
$$;

-- ---------------------------------------------------------------------------
-- recent_exercises: exercises from the caller's completed workouts, newest
-- first, one row per exercise.
-- ---------------------------------------------------------------------------
create or replace function public.recent_exercises(p_limit integer default 10)
returns table (exercise_id uuid, last_used_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select we.exercise_id, max(w.started_at) as last_used_at
  from public.workout_exercises we
  join public.workouts w on w.id = we.workout_id
  where w.user_id = (select auth.uid())
    and w.status = 'completed'
    and we.status = 'done'
  group by we.exercise_id
  order by last_used_at desc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

-- ---------------------------------------------------------------------------
-- Lock tracking_type once the exercise appears in a workout log.
-- errcode GL001 lets the app show a field error.
-- ---------------------------------------------------------------------------
create or replace function private.lock_logged_tracking_type()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.tracking_type is distinct from old.tracking_type
     and exists (
       -- Only rows logged AS this exercise; swapped_from rows hold no sets of it.
       select 1 from public.workout_exercises we
       where we.exercise_id = old.id
     ) then
    raise exception 'Tracking type can''t change after the exercise has been logged'
      using errcode = 'GL001';
  end if;

  return new;
end;
$$;

revoke execute on function private.lock_logged_tracking_type() from public, anon;
grant execute on function private.lock_logged_tracking_type() to authenticated, service_role;

create trigger exercises_lock_tracking_type
  before update of tracking_type on public.exercises
  for each row execute function private.lock_logged_tracking_type();

-- ---------------------------------------------------------------------------
-- Grants: authenticated users only.
-- ---------------------------------------------------------------------------
revoke execute on function public.delete_custom_exercise(uuid) from public, anon;
revoke execute on function public.recent_exercises(integer) from public, anon;

grant execute on function public.delete_custom_exercise(uuid) to authenticated, service_role;
grant execute on function public.recent_exercises(integer) to authenticated, service_role;
