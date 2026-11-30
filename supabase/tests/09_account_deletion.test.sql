-- Phase 8 database tests: deleting an auth user removes all of their data
-- (what the delete-account Edge Function relies on, SPEC 3.3).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): user A with data in every user table, user B as a control.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

-- Custom exercises (A's is used everywhere below, so the deferred FKs are exercised).
insert into public.exercises (id, user_id, name, muscle_group_id, equipment, tracking_type) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-111111111111', 'A Custom', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-0000000000b1', '22222222-2222-2222-2222-222222222222', 'B Custom', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps');

insert into public.exercise_notes (user_id, exercise_id, note) values
  ('11111111-1111-1111-1111-111111111111', 'eeeeeeee-0000-0000-0000-0000000000a1', 'A custom note'),
  ('11111111-1111-1111-1111-111111111111', '20000000-0000-0000-0001-000000000001', 'A premade note'),
  ('22222222-2222-2222-2222-222222222222', '20000000-0000-0000-0001-000000000001', 'B premade note');

-- A's custom split.
insert into public.split_templates (id, user_id, name) values
  ('aaaaaaaa-5555-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A Split');
insert into public.template_days (id, template_id, position, name) values
  ('aaaaaaaa-6666-0000-0000-000000000001', 'aaaaaaaa-5555-0000-0000-000000000001', 0, 'Day 1');
insert into public.template_exercises (template_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds) values
  ('aaaaaaaa-6666-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000000a1', 0, 3, 8, 12, 90);

-- Programs (A's started from the custom split) with days, exercises and a skip.
insert into public.programs (id, user_id, template_id, name, status, schedule_mode, total_weeks, start_date) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-5555-0000-0000-000000000001', 'A Program', 'active', 'fixed_weekdays', 8, '2026-12-07'),
  ('aaaaaaaa-0000-0000-0000-0000000000a2', '11111111-1111-1111-1111-111111111111', null, 'A Saved', 'saved', 'sequence', 8, null),
  ('bbbbbbbb-0000-0000-0000-0000000000b1', '22222222-2222-2222-2222-222222222222', null, 'B Program', 'active', 'fixed_weekdays', 8, '2026-12-07');
insert into public.program_days (id, program_id, position, name, weekday) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000a1', 0, 'Push A', 1),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000a2', 0, 'Old Day', null),
  ('bbbbbbbb-1111-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-0000000000b1', 0, 'B Day', 1);
insert into public.program_exercises (program_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000000a1', 0, 3, 8, 12, 90),
  ('aaaaaaaa-1111-0000-0000-000000000001', '20000000-0000-0000-0001-000000000001', 1, 3, 5, 8, 150),
  ('bbbbbbbb-1111-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000000b1', 0, 3, 8, 12, 90);
insert into public.program_day_skips (program_day_id, program_week) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 1),
  ('bbbbbbbb-1111-0000-0000-000000000001', 1);

-- Logged workouts: A's swapped from a premade exercise to the custom one.
insert into public.workouts (id, user_id, program_id, program_day_id, day_name, program_week, status, started_at, ended_at) values
  ('aaaaaaaa-7777-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-1111-0000-0000-000000000001', 'Push A', 1, 'completed', '2026-12-07 10:00+00', '2026-12-07 11:00+00'),
  ('bbbbbbbb-7777-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-0000000000b1', 'bbbbbbbb-1111-0000-0000-000000000001', 'B Day', 1, 'completed', '2026-12-07 10:00+00', '2026-12-07 11:00+00');
insert into public.workout_exercises (id, workout_id, exercise_id, exercise_name, position, status, swapped_from_exercise_id) values
  ('aaaaaaaa-8888-0000-0000-000000000001', 'aaaaaaaa-7777-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000000a1', 'A Custom', 0, 'done', '20000000-0000-0000-0001-000000000001'),
  ('bbbbbbbb-8888-0000-0000-000000000001', 'bbbbbbbb-7777-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000000b1', 'B Custom', 0, 'done', null);
insert into public.workout_sets (workout_exercise_id, set_number, weight_kg, reps, completed_at) values
  ('aaaaaaaa-8888-0000-0000-000000000001', 1, 50, 10, '2026-12-07 10:05+00'),
  ('bbbbbbbb-8888-0000-0000-000000000001', 1, 60, 8, '2026-12-07 10:05+00');

-- A's settings were changed, so the profile row is not just the default.
update public.profiles set unit = 'lb', weight_step = 5 where id = '11111111-1111-1111-1111-111111111111';

-- Sanity check: A has data in every table.
select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 1, 'A has a profile');
select is((select count(*)::int from public.workout_sets ws join public.workout_exercises we on we.id = ws.workout_exercise_id join public.workouts w on w.id = we.workout_id where w.user_id = '11111111-1111-1111-1111-111111111111'), 1, 'A has a logged set');

-- ---------------------------------------------------------------------------
-- Delete A (what auth.admin.deleteUser does)
-- ---------------------------------------------------------------------------
select lives_ok(
  $$delete from auth.users where id = '11111111-1111-1111-1111-111111111111'$$,
  'deleting the auth user succeeds'
);
-- The exercise FKs are deferred: check them now, as the real commit would.
select lives_ok($$set constraints all immediate$$, 'no deferred foreign key blocks the delete');

-- Nothing of A's is left.
select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 0, 'profile deleted');
select is((select count(*)::int from public.exercises where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'custom exercises deleted');
select is((select count(*)::int from public.exercise_notes where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'exercise notes deleted');
select is((select count(*)::int from public.split_templates where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'custom splits deleted');
select is((select count(*)::int from public.template_days where id = 'aaaaaaaa-6666-0000-0000-000000000001'), 0, 'template days deleted');
select is((select count(*)::int from public.template_exercises where template_day_id = 'aaaaaaaa-6666-0000-0000-000000000001'), 0, 'template exercises deleted');
select is((select count(*)::int from public.programs where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'programs deleted');
select is((select count(*)::int from public.program_days where program_id in ('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a2')), 0, 'program days deleted');
select is((select count(*)::int from public.program_exercises where program_day_id = 'aaaaaaaa-1111-0000-0000-000000000001'), 0, 'program exercises deleted');
select is((select count(*)::int from public.program_day_skips where program_day_id = 'aaaaaaaa-1111-0000-0000-000000000001'), 0, 'day skips deleted');
select is((select count(*)::int from public.workouts where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'workouts deleted');
select is((select count(*)::int from public.workout_exercises where workout_id = 'aaaaaaaa-7777-0000-0000-000000000001'), 0, 'workout exercises deleted');
select is((select count(*)::int from public.workout_sets where workout_exercise_id = 'aaaaaaaa-8888-0000-0000-000000000001'), 0, 'workout sets deleted');

-- Every public table with a user_id column has no rows left for A (catches tables added later).
with user_tables as materialized (
  select c.table_name
  from information_schema.columns c
  join information_schema.tables t
    on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'public' and c.column_name = 'user_id' and t.table_type = 'BASE TABLE'
)
select is(
  (
    select count(*)::int
    from user_tables
    where (xpath(
      '/row/n/text()',
      query_to_xml(
        format('select count(*) as n from public.%I where user_id = %L', table_name, '11111111-1111-1111-1111-111111111111'),
        false, true, ''
      )
    ))[1]::text::int > 0
  ),
  0,
  'no public table has rows left for the deleted user'
);

-- B and the premade content are untouched.
select is((select count(*)::int from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 1, 'B profile kept');
select is((select count(*)::int from public.exercises where user_id = '22222222-2222-2222-2222-222222222222'), 1, 'B custom exercise kept');
select is((select count(*)::int from public.exercise_notes where user_id = '22222222-2222-2222-2222-222222222222'), 1, 'B note kept');
select is((select count(*)::int from public.programs where user_id = '22222222-2222-2222-2222-222222222222'), 1, 'B program kept');
select is((select count(*)::int from public.program_exercises where program_day_id = 'bbbbbbbb-1111-0000-0000-000000000001'), 1, 'B program exercise kept');
select is((select count(*)::int from public.program_day_skips where program_day_id = 'bbbbbbbb-1111-0000-0000-000000000001'), 1, 'B skip kept');
select is((select count(*)::int from public.workout_sets where workout_exercise_id = 'bbbbbbbb-8888-0000-0000-000000000001'), 1, 'B logged set kept');
select is((select count(*)::int from public.exercises where id = '20000000-0000-0000-0001-000000000001'), 1, 'premade exercise kept');
select is((select count(*)::int from public.split_templates where user_id is null), 3, 'premade splits kept');

select * from finish();
rollback;
