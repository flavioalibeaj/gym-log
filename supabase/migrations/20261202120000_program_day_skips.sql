-- Phase 5: skipped program days.
--
-- In fixed-weekday mode the dashboard says "You missed Pull A on Tuesday" with
-- Do it now / Skip. Skip stores a row here, so the day stops counting as
-- missed for that program week. One row per (day, week).
--
-- Skips are part of the program, not of the logs: deleting the day or the
-- program removes them (cascade). Workout history is never touched.

create table public.program_day_skips (
  id uuid primary key default gen_random_uuid(),
  program_day_id uuid not null references public.program_days (id) on delete cascade,
  program_week integer not null check (program_week between 1 and 104),
  created_at timestamptz not null default now(),
  constraint program_day_skips_day_week_key unique (program_day_id, program_week)
);

-- The unique constraint's index starts with program_day_id, so it covers the FK.

alter table public.program_day_skips enable row level security;

create policy "program_day_skips: read own via program"
  on public.program_day_skips for select to authenticated
  using (
    exists (
      select 1
      from public.program_days d
      join public.programs p on p.id = d.program_id
      where d.id = program_day_skips.program_day_id
        and p.user_id = (select auth.uid())
    )
  );

create policy "program_day_skips: insert own via program"
  on public.program_day_skips for insert to authenticated
  with check (
    exists (
      select 1
      from public.program_days d
      join public.programs p on p.id = d.program_id
      where d.id = program_day_skips.program_day_id
        and p.user_id = (select auth.uid())
    )
  );

create policy "program_day_skips: delete own via program"
  on public.program_day_skips for delete to authenticated
  using (
    exists (
      select 1
      from public.program_days d
      join public.programs p on p.id = d.program_id
      where d.id = program_day_skips.program_day_id
        and p.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Grants (explicit, see 20261130130000_table_grants.sql). No update: a skip
-- is added or removed, never changed.
-- ---------------------------------------------------------------------------
revoke all on public.program_day_skips from anon;
grant select, insert, delete on public.program_day_skips to authenticated;
