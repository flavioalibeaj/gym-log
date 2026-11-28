-- Explicit table privileges for the API roles.
--
-- Earlier migrations relied on Supabase's default privileges (every new
-- public table granted to anon/authenticated). The local stack still has
-- them, but newer hosted projects don't, so on the hosted project
-- `authenticated` couldn't read any table (42501 permission denied).
--
-- From now on privileges are explicit:
-- 1. Default privileges for tables created by `postgres` no longer grant
--    anything to anon/authenticated, so local behaves like hosted and a
--    missing grant shows up in local tests too.
-- 2. Every existing table gets exactly the privileges its RLS policies need.
--    RLS still decides which rows. anon keeps nothing; nobody gets TRUNCATE,
--    REFERENCES or TRIGGER.
--
-- New tables must add their own `grant ... to authenticated`.

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;

-- Read-only for users.
grant select on public.muscle_groups to authenticated;

-- One row per user, created by the sign-up trigger, removed by cascade.
grant select, update on public.profiles to authenticated;

-- Readable premade rows + the user's own rows (see the policies).
grant select, insert, update, delete on
  public.exercises,
  public.exercise_notes,
  public.split_templates,
  public.template_days,
  public.template_exercises,
  public.programs,
  public.program_days,
  public.program_exercises,
  public.workouts,
  public.workout_exercises,
  public.workout_sets
to authenticated;
