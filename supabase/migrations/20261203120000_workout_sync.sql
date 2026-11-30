-- Phase 6: workout sync and "last time".
--
-- Workouts are logged on the device (SQLite) and uploaded once they're
-- finished. The device generates every id, so an upload can be retried
-- safely: sync_workout inserts the whole tree in one transaction and does
-- nothing if the workout is already there.
--
-- program_last_sets feeds the "Last time" line on the active workout screen.
--
-- Both are SECURITY INVOKER: RLS applies to every read and write, so the
-- existing policies (ownership, private.can_use_exercise) and check
-- constraints validate the payload.

-- ---------------------------------------------------------------------------
-- sync_workout: upload one completed workout.
--
-- Payload (snake_case, like the tables):
-- {
--   "id", "program_id", "program_day_id", "day_name", "program_week",
--   "status": "completed", "started_at", "ended_at",
--   "exercises": [{
--     "id", "exercise_id", "exercise_name", "position", "status",
--     "swapped_from_exercise_id", "planned_sets", "rep_min", "rep_max", "rest_seconds",
--     "sets": [{
--       "id", "set_number", "weight_kg", "reps", "duration_seconds", "distance_m",
--       "rir", "set_type", "note", "failed_last_rep", "reps_uncertain", "completed_at"
--     }]
--   }]
-- }
--
-- program_id / program_day_id are dropped (null) when the caller can't see
-- them anymore, e.g. the program was deleted or reverted while the workout
-- waited offline. day_name keeps the snapshot.
-- ---------------------------------------------------------------------------
create or replace function public.sync_workout(p_workout jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_program_id uuid;
  v_program_day_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_workout is null or jsonb_typeof(p_workout) <> 'object' then
    raise exception 'The workout is missing' using errcode = '22023';
  end if;

  if p_workout ->> 'status' is distinct from 'completed' then
    raise exception 'Only completed workouts can be synced' using errcode = '22023';
  end if;

  if jsonb_typeof(coalesce(p_workout -> 'exercises', '[]'::jsonb)) <> 'array' then
    raise exception 'The workout exercises must be a list' using errcode = '22023';
  end if;

  v_id := (p_workout ->> 'id')::uuid;
  if v_id is null then
    raise exception 'The workout id is missing' using errcode = '22023';
  end if;

  -- Already uploaded (an earlier attempt whose response was lost).
  if exists (select 1 from public.workouts w where w.id = v_id) then
    return;
  end if;

  -- RLS only shows the caller's own programs and days.
  select p.id into v_program_id
  from public.programs p
  where p.id = (p_workout ->> 'program_id')::uuid;

  select d.id into v_program_day_id
  from public.program_days d
  where d.id = (p_workout ->> 'program_day_id')::uuid
    and d.program_id = v_program_id;

  insert into public.workouts (
    id, program_id, program_day_id, day_name, program_week, status, started_at, ended_at
  )
  values (
    v_id,
    v_program_id,
    v_program_day_id,
    p_workout ->> 'day_name',
    (p_workout ->> 'program_week')::integer,
    'completed',
    (p_workout ->> 'started_at')::timestamptz,
    (p_workout ->> 'ended_at')::timestamptz
  );

  insert into public.workout_exercises (
    id, workout_id, exercise_id, exercise_name, position, status,
    swapped_from_exercise_id, planned_sets, rep_min, rep_max, rest_seconds
  )
  select
    e.id, v_id, e.exercise_id, e.exercise_name, e.position, coalesce(e.status, 'done'),
    e.swapped_from_exercise_id, e.planned_sets, e.rep_min, e.rep_max, e.rest_seconds
  from jsonb_to_recordset(coalesce(p_workout -> 'exercises', '[]'::jsonb)) as e (
    id uuid,
    exercise_id uuid,
    exercise_name text,
    position integer,
    status public.workout_exercise_status,
    swapped_from_exercise_id uuid,
    planned_sets integer,
    rep_min integer,
    rep_max integer,
    rest_seconds integer
  );

  insert into public.workout_sets (
    id, workout_exercise_id, set_number, weight_kg, reps, duration_seconds, distance_m,
    rir, set_type, note, failed_last_rep, reps_uncertain, completed_at
  )
  select
    s.id, (e.value ->> 'id')::uuid, s.set_number, s.weight_kg, s.reps, s.duration_seconds,
    s.distance_m, s.rir, s.set_type, s.note, coalesce(s.failed_last_rep, false),
    coalesce(s.reps_uncertain, false), s.completed_at
  from jsonb_array_elements(coalesce(p_workout -> 'exercises', '[]'::jsonb)) as e (value)
  cross join lateral jsonb_to_recordset(coalesce(e.value -> 'sets', '[]'::jsonb)) as s (
    id uuid,
    set_number integer,
    weight_kg numeric,
    reps integer,
    duration_seconds integer,
    distance_m numeric,
    rir integer,
    set_type public.set_type,
    note text,
    failed_last_rep boolean,
    reps_uncertain boolean,
    completed_at timestamptz
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- program_last_sets: for every exercise done in a program, the completed sets
-- of its most recent completed session in that program.
-- ---------------------------------------------------------------------------
create or replace function public.program_last_sets(p_program_id uuid)
returns table (
  exercise_id uuid,
  workout_id uuid,
  started_at timestamptz,
  set_number integer,
  weight_kg numeric,
  reps integer,
  duration_seconds integer,
  distance_m numeric,
  rir integer,
  set_type public.set_type,
  note text,
  failed_last_rep boolean,
  reps_uncertain boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with latest as (
    select distinct on (we.exercise_id)
      we.exercise_id,
      we.id as workout_exercise_id,
      w.id as workout_id,
      w.started_at
    from public.workout_exercises we
    join public.workouts w on w.id = we.workout_id
    where w.program_id = p_program_id
      and w.status = 'completed'
      and we.status = 'done'
      and exists (
        select 1
        from public.workout_sets s
        where s.workout_exercise_id = we.id and s.completed_at is not null
      )
    order by we.exercise_id, w.started_at desc, we.position
  )
  select
    l.exercise_id, l.workout_id, l.started_at, s.set_number, s.weight_kg, s.reps,
    s.duration_seconds, s.distance_m, s.rir, s.set_type, s.note, s.failed_last_rep,
    s.reps_uncertain
  from latest l
  join public.workout_sets s on s.workout_exercise_id = l.workout_exercise_id
  where s.completed_at is not null
  order by l.exercise_id, s.set_number;
$$;

-- ---------------------------------------------------------------------------
-- Grants: authenticated only.
-- ---------------------------------------------------------------------------
revoke execute on function public.sync_workout(jsonb) from public, anon;
revoke execute on function public.program_last_sets(uuid) from public, anon;

grant execute on function public.sync_workout(jsonb) to authenticated, service_role;
grant execute on function public.program_last_sets(uuid) to authenticated, service_role;
