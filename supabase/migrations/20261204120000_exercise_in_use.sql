-- Phase 6: delete vs archive for custom exercises.
--
-- The exercise screen offers Delete only when nothing uses the exercise, and
-- Archive otherwise. custom_exercise_in_use tells the app what the server
-- knows; the app adds workouts still on the device that haven't synced.
--
-- Archive and restore are plain updates of archived_at (the "exercises: write
-- own" policy allows them). delete_custom_exercise keeps archiving when the
-- exercise is in use, as a safety net.

create or replace function public.custom_exercise_in_use(p_exercise_id uuid)
returns boolean
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  -- Only the caller's own custom exercises (RLS hides other users' rows).
  perform 1
  from public.exercises e
  where e.id = p_exercise_id and e.user_id = (select auth.uid());

  if not found then
    raise exception 'Exercise not found' using errcode = 'P0002';
  end if;

  return private.exercise_in_use(p_exercise_id);
end;
$$;

revoke execute on function public.custom_exercise_in_use(uuid) from public, anon;
grant execute on function public.custom_exercise_in_use(uuid) to authenticated, service_role;
