-- Phase 0: workout logs. These are snapshots: editing or deleting programs
-- never rewrites them (FKs to programs use ON DELETE SET NULL, names and
-- planned values are copied).
--
-- IDs are generated on the device so sync retries are idempotent upserts.
-- No uniqueness on positions / set numbers here, so offline reorders and
-- row-by-row sync can't trip over transient duplicates.

-- ---------------------------------------------------------------------------
-- workouts (user-owned)
-- ---------------------------------------------------------------------------
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id uuid references public.programs (id) on delete set null,
  program_day_id uuid references public.program_days (id) on delete set null,
  day_name text not null check (char_length(btrim(day_name)) between 1 and 100),
  program_week integer check (program_week >= 1),
  status public.workout_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  notes text check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  constraint workouts_ended_after_started check (ended_at is null or ended_at >= started_at),
  constraint workouts_completed_has_end check (status <> 'completed' or ended_at is not null)
);

create index workouts_user_started_idx on public.workouts (user_id, started_at desc);
create index workouts_program_id_idx on public.workouts (program_id);
create index workouts_program_day_id_idx on public.workouts (program_day_id);

alter table public.workouts enable row level security;

create policy "workouts: read own"
  on public.workouts for select to authenticated
  using (user_id = (select auth.uid()));

create policy "workouts: write own"
  on public.workouts for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      program_id is null
      or exists (
        select 1 from public.programs p
        where p.id = workouts.program_id
          and p.user_id = (select auth.uid())
      )
    )
    and (
      program_day_id is null
      or exists (
        select 1
        from public.program_days d
        join public.programs p on p.id = d.program_id
        where d.id = workouts.program_day_id
          and p.user_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- workout_exercises
-- ---------------------------------------------------------------------------
create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  -- NO ACTION, deferred to commit: logged exercises can't be hard-deleted
  -- (archive them instead), but account deletion still works because the
  -- check runs after the cascade has also removed the user's workouts.
  exercise_id uuid not null references public.exercises (id) deferrable initially deferred,
  exercise_name text not null check (char_length(btrim(exercise_name)) between 1 and 100),
  position integer not null check (position >= 0),
  status public.workout_exercise_status not null default 'done',
  swapped_from_exercise_id uuid references public.exercises (id) deferrable initially deferred,
  planned_sets integer check (planned_sets between 0 and 20),
  rep_min integer check (rep_min >= 1),
  rep_max integer check (rep_max <= 100),
  rest_seconds integer check (rest_seconds between 0 and 3600),
  constraint workout_exercises_rep_range check (rep_min is null or rep_max is null or rep_min <= rep_max)
);

create index workout_exercises_workout_id_idx on public.workout_exercises (workout_id);
create index workout_exercises_exercise_id_idx on public.workout_exercises (exercise_id);
create index workout_exercises_swapped_from_idx on public.workout_exercises (swapped_from_exercise_id);

alter table public.workout_exercises enable row level security;

create policy "workout_exercises: own via workout"
  on public.workout_exercises for all to authenticated
  using (
    exists (
      select 1 from public.workouts w
      where w.id = workout_exercises.workout_id
        and w.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workouts w
      where w.id = workout_exercises.workout_id
        and w.user_id = (select auth.uid())
    )
    and private.can_use_exercise(exercise_id)
    and (swapped_from_exercise_id is null or private.can_use_exercise(swapped_from_exercise_id))
  );

-- ---------------------------------------------------------------------------
-- workout_sets
-- ---------------------------------------------------------------------------
create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  set_number integer not null check (set_number >= 1),
  -- Always kg. For assisted_reps this is the assistance weight; for
  -- bodyweight_reps it's the added weight.
  weight_kg numeric(7, 2) check (weight_kg between 0 and 2000),
  -- The number as entered (10 for "10f").
  reps integer check (reps between 0 and 1000),
  duration_seconds integer check (duration_seconds between 0 and 86400),
  distance_m numeric(9, 2) check (distance_m >= 0),
  rir integer check (rir between 0 and 10),
  set_type public.set_type,
  note text check (char_length(note) <= 1000),
  -- "f" marker: completed reps = reps - 1.
  failed_last_rep boolean not null default false,
  -- "?" marker: reps is a best guess.
  reps_uncertain boolean not null default false,
  completed_at timestamptz,
  constraint workout_sets_failed_requires_reps check (not failed_last_rep or reps >= 1)
);

create index workout_sets_workout_exercise_id_idx on public.workout_sets (workout_exercise_id);

alter table public.workout_sets enable row level security;

create policy "workout_sets: own via workout"
  on public.workout_sets for all to authenticated
  using (
    exists (
      select 1
      from public.workout_exercises we
      join public.workouts w on w.id = we.workout_id
      where we.id = workout_sets.workout_exercise_id
        and w.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workout_exercises we
      join public.workouts w on w.id = we.workout_id
      where we.id = workout_sets.workout_exercise_id
        and w.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.workouts, public.workout_exercises, public.workout_sets from anon;
revoke truncate, references, trigger
  on public.workouts, public.workout_exercises, public.workout_sets
  from authenticated;
