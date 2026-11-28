-- Table privileges for the API roles. RLS decides rows; these decide whether
-- a role may touch a table at all. Without them hosted Supabase answers
-- 42501 even when a policy would allow the row.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- authenticated: exactly what the policies need
-- ---------------------------------------------------------------------------
select table_privs_are('public', 'muscle_groups', 'authenticated', array['SELECT'],
  'authenticated can only read muscle_groups');
select table_privs_are('public', 'profiles', 'authenticated', array['SELECT', 'UPDATE'],
  'authenticated can read and update profiles');

select table_privs_are('public', t, 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  format('authenticated has DML (no TRUNCATE/REFERENCES/TRIGGER) on %s', t))
from unnest(array[
  'exercises', 'exercise_notes',
  'split_templates', 'template_days', 'template_exercises',
  'programs', 'program_days', 'program_exercises',
  'workouts', 'workout_exercises', 'workout_sets'
]) as t;

-- ---------------------------------------------------------------------------
-- anon: nothing, on every public table
-- ---------------------------------------------------------------------------
select table_privs_are('public', tablename::name, 'anon', array[]::text[],
  format('anon has no privileges on %s', tablename))
from pg_tables
where schemaname = 'public';

-- ---------------------------------------------------------------------------
-- Every public table is granted to authenticated (catches a new table that
-- forgot its grant, since default privileges no longer cover it)
-- ---------------------------------------------------------------------------
select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c
   where c.relnamespace = 'public'::regnamespace
     and c.relkind = 'r'
     and not has_table_privilege('authenticated', c.oid, 'select')),
  null,
  'authenticated can select from every public table'
);

-- ---------------------------------------------------------------------------
-- End to end: a signed-in user can read the library through RLS
-- ---------------------------------------------------------------------------
insert into auth.users (id, email)
values ('11111111-1111-1111-1111-111111111111', 'a@example.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*)::int from public.muscle_groups), 11, 'signed-in user reads the muscle groups');
select is((select count(*)::int from public.exercises where archived_at is null), 90, 'signed-in user reads the exercise library');
select lives_ok(
  $$insert into public.exercise_notes (exercise_id, note) values ('20000000-0000-0000-0001-000000000001', 'tip')$$,
  'signed-in user saves a note'
);

select * from finish();
rollback;
