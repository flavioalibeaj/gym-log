-- Phase 0: profiles, muscle groups, exercises, exercise notes.

-- ---------------------------------------------------------------------------
-- profiles (user-owned, id = auth.users.id, created by trigger on sign-up)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  unit public.weight_unit not null default 'kg',
  default_rest_seconds integer not null default 90
    check (default_rest_seconds between 0 and 3600),
  -- Step for the +/- buttons, in the user's current `unit`.
  -- The app resets it to 2.5 (kg) / 5 (lb) when the unit changes.
  weight_step numeric(5, 2) not null default 2.5
    check (weight_step > 0 and weight_step <= 50),
  show_rir boolean not null default false,
  show_set_type boolean not null default false,
  keep_awake boolean not null default true,
  timer_alert public.timer_alert not null default 'both',
  theme public.app_theme not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

alter table public.profiles enable row level security;

-- No insert/delete policies: the sign-up trigger creates the row and
-- deleting the auth user cascades.
create policy "profiles: read own"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- muscle_groups (premade, read-only for users)
-- ---------------------------------------------------------------------------
create table public.muscle_groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9_-]+$'),
  name text not null check (char_length(name) between 1 and 50),
  sort_order integer not null default 0
);

alter table public.muscle_groups enable row level security;

create policy "muscle_groups: read all"
  on public.muscle_groups for select to authenticated
  using (true);

revoke insert, update, delete on public.muscle_groups from authenticated;

-- ---------------------------------------------------------------------------
-- exercises (shared + owned: user_id null = premade)
-- ---------------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  muscle_group_id uuid not null references public.muscle_groups (id),
  equipment text check (equipment is null or char_length(equipment) between 1 and 50),
  tracking_type public.tracking_type not null default 'weight_reps',
  default_rest_seconds integer check (default_rest_seconds between 0 and 3600),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create index exercises_user_id_idx on public.exercises (user_id);
create index exercises_muscle_group_id_idx on public.exercises (muscle_group_id);
-- No duplicate active names per owner (premade rows share user_id null).
create unique index exercises_owner_name_key
  on public.exercises (user_id, lower(btrim(name))) nulls not distinct
  where archived_at is null;

alter table public.exercises enable row level security;

create policy "exercises: read premade and own"
  on public.exercises for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

create policy "exercises: write own"
  on public.exercises for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- True when the current user may reference this exercise (premade or own,
-- archived included so history stays valid). Used in WITH CHECK clauses so a
-- client can't point at someone else's custom exercise by UUID.
create or replace function private.can_use_exercise(p_exercise_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.exercises e
    where e.id = p_exercise_id
      and (e.user_id is null or e.user_id = (select auth.uid()))
  );
$$;

revoke execute on function private.can_use_exercise(uuid) from public, anon;
grant execute on function private.can_use_exercise(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- exercise_notes (user-owned, one note per user per exercise)
-- ---------------------------------------------------------------------------
create table public.exercise_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  note text not null check (char_length(note) <= 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create index exercise_notes_exercise_id_idx on public.exercise_notes (exercise_id);

create trigger exercise_notes_set_updated_at
  before update on public.exercise_notes
  for each row execute function private.set_updated_at();

alter table public.exercise_notes enable row level security;

create policy "exercise_notes: read own"
  on public.exercise_notes for select to authenticated
  using (user_id = (select auth.uid()));

create policy "exercise_notes: insert own"
  on public.exercise_notes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.can_use_exercise(exercise_id)
  );

create policy "exercise_notes: update own"
  on public.exercise_notes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and private.can_use_exercise(exercise_id)
  );

create policy "exercise_notes: delete own"
  on public.exercise_notes for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants: nothing for anon; no TRUNCATE (it bypasses RLS) for clients.
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.muscle_groups, public.exercises, public.exercise_notes from anon;
revoke truncate, references, trigger
  on public.profiles, public.muscle_groups, public.exercises, public.exercise_notes
  from authenticated;
