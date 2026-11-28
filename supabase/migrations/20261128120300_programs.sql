-- Phase 0: programs (the user's own copy of a split).

-- ---------------------------------------------------------------------------
-- programs (user-owned)
-- ---------------------------------------------------------------------------
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- null if built from scratch, or if the source custom template was deleted.
  template_id uuid references public.split_templates (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  status public.program_status not null default 'saved',
  schedule_mode public.schedule_mode not null default 'fixed_weekdays',
  total_weeks integer not null default 8 check (total_weeks between 1 and 104),
  start_date date,
  notes text check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index programs_user_id_idx on public.programs (user_id);
create index programs_template_id_idx on public.programs (template_id);
-- One active program per user.
create unique index programs_one_active_per_user
  on public.programs (user_id)
  where status = 'active';

create trigger programs_set_updated_at
  before update on public.programs
  for each row execute function private.set_updated_at();

alter table public.programs enable row level security;

create policy "programs: read own"
  on public.programs for select to authenticated
  using (user_id = (select auth.uid()));

create policy "programs: write own"
  on public.programs for all to authenticated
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

-- ---------------------------------------------------------------------------
-- program_days
-- ---------------------------------------------------------------------------
create table public.program_days (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 50),
  weekday smallint check (weekday between 0 and 6),
  constraint program_days_position_key unique (program_id, position)
    deferrable initially deferred
);

alter table public.program_days enable row level security;

create policy "program_days: own via program"
  on public.program_days for all to authenticated
  using (
    exists (
      select 1 from public.programs p
      where p.id = program_days.program_id
        and p.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.programs p
      where p.id = program_days.program_id
        and p.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- program_exercises
-- ---------------------------------------------------------------------------
create table public.program_exercises (
  id uuid primary key default gen_random_uuid(),
  program_day_id uuid not null references public.program_days (id) on delete cascade,
  -- Deferred NO ACTION: see workout_exercises.exercise_id.
  exercise_id uuid not null references public.exercises (id) deferrable initially deferred,
  position integer not null check (position >= 0),
  sets integer not null check (sets between 1 and 20),
  rep_min integer not null check (rep_min >= 1),
  rep_max integer not null check (rep_max <= 100),
  rest_seconds integer not null check (rest_seconds between 0 and 3600),
  set_progression jsonb check (private.is_valid_set_progression(set_progression)),
  constraint program_exercises_rep_range check (rep_min <= rep_max),
  constraint program_exercises_position_key unique (program_day_id, position)
    deferrable initially deferred
);

create index program_exercises_exercise_id_idx on public.program_exercises (exercise_id);

alter table public.program_exercises enable row level security;

create policy "program_exercises: own via program"
  on public.program_exercises for all to authenticated
  using (
    exists (
      select 1
      from public.program_days d
      join public.programs p on p.id = d.program_id
      where d.id = program_exercises.program_day_id
        and p.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.program_days d
      join public.programs p on p.id = d.program_id
      where d.id = program_exercises.program_day_id
        and p.user_id = (select auth.uid())
    )
    and private.can_use_exercise(exercise_id)
  );

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.programs, public.program_days, public.program_exercises from anon;
revoke truncate, references, trigger
  on public.programs, public.program_days, public.program_exercises
  from authenticated;
