-- Phase 0: split templates (premade + custom).
-- Weekdays are 0-6 with 0 = Sunday (matches JS Date.getDay()).

-- ---------------------------------------------------------------------------
-- split_templates (shared + owned)
-- ---------------------------------------------------------------------------
create table public.split_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  slug text check (slug ~ '^[a-z0-9_-]+$'),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  description text check (char_length(description) <= 2000),
  default_weeks integer not null default 8 check (default_weeks between 1 and 104),
  created_at timestamptz not null default now()
);

create index split_templates_user_id_idx on public.split_templates (user_id);
create unique index split_templates_premade_slug_key
  on public.split_templates (slug)
  where user_id is null;

alter table public.split_templates enable row level security;

create policy "split_templates: read premade and own"
  on public.split_templates for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

create policy "split_templates: write own"
  on public.split_templates for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- template_days
-- ---------------------------------------------------------------------------
create table public.template_days (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.split_templates (id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 50),
  default_weekday smallint check (default_weekday between 0 and 6),
  -- Deferred so reorders can swap positions inside one transaction.
  -- Its index (template_id, position) also covers the FK.
  constraint template_days_position_key unique (template_id, position)
    deferrable initially deferred
);

alter table public.template_days enable row level security;

create policy "template_days: read premade and own"
  on public.template_days for select to authenticated
  using (
    exists (
      select 1 from public.split_templates t
      where t.id = template_days.template_id
        and (t.user_id is null or t.user_id = (select auth.uid()))
    )
  );

create policy "template_days: write own"
  on public.template_days for all to authenticated
  using (
    exists (
      select 1 from public.split_templates t
      where t.id = template_days.template_id
        and t.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.split_templates t
      where t.id = template_days.template_id
        and t.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- template_exercises
-- ---------------------------------------------------------------------------
create table public.template_exercises (
  id uuid primary key default gen_random_uuid(),
  template_day_id uuid not null references public.template_days (id) on delete cascade,
  -- NO ACTION, deferred to commit: an exercise in use can't be hard-deleted,
  -- but account deletion (cascading both tables) still succeeds.
  exercise_id uuid not null references public.exercises (id) deferrable initially deferred,
  position integer not null check (position >= 0),
  sets integer not null check (sets between 1 and 20),
  rep_min integer not null check (rep_min >= 1),
  rep_max integer not null check (rep_max <= 100),
  rest_seconds integer not null check (rest_seconds between 0 and 3600),
  set_progression jsonb check (private.is_valid_set_progression(set_progression)),
  constraint template_exercises_rep_range check (rep_min <= rep_max),
  constraint template_exercises_position_key unique (template_day_id, position)
    deferrable initially deferred
);

create index template_exercises_exercise_id_idx on public.template_exercises (exercise_id);

alter table public.template_exercises enable row level security;

create policy "template_exercises: read premade and own"
  on public.template_exercises for select to authenticated
  using (
    exists (
      select 1
      from public.template_days d
      join public.split_templates t on t.id = d.template_id
      where d.id = template_exercises.template_day_id
        and (t.user_id is null or t.user_id = (select auth.uid()))
    )
  );

create policy "template_exercises: write own"
  on public.template_exercises for all to authenticated
  using (
    exists (
      select 1
      from public.template_days d
      join public.split_templates t on t.id = d.template_id
      where d.id = template_exercises.template_day_id
        and t.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.template_days d
      join public.split_templates t on t.id = d.template_id
      where d.id = template_exercises.template_day_id
        and t.user_id = (select auth.uid())
    )
    and private.can_use_exercise(exercise_id)
  );

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.split_templates, public.template_days, public.template_exercises from anon;
revoke truncate, references, trigger
  on public.split_templates, public.template_days, public.template_exercises
  from authenticated;
