-- Phase 3 database tests: delete_custom_exercise, recent_exercises,
-- the tracking_type lock and the duplicate-name index.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres). Uses the seeded Chest group and Barbell Bench Press.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

-- A: unused (1), logged (2), in a program only (3), swapped-from only (4)
-- B: one custom exercise (b)
insert into public.exercises (id, user_id, name, muscle_group_id, equipment, tracking_type) values
  ('eeeeeeee-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A Unused', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'A Logged', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'A In Program', '10000000-0000-0000-0000-000000000001', 'cable', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'A Swapped Out', '10000000-0000-0000-0000-000000000001', 'cable', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-00000000000b', '22222222-2222-2222-2222-222222222222', 'B Custom', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps');

insert into public.exercise_notes (user_id, exercise_id, note) values
  ('11111111-1111-1111-1111-111111111111', 'eeeeeeee-0000-0000-0000-000000000001', 'note on unused'),
  ('11111111-1111-1111-1111-111111111111', 'eeeeeeee-0000-0000-0000-000000000002', 'note on logged');

insert into public.programs (id, user_id, name, status, schedule_mode, total_weeks, start_date)
values ('fafafafa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A Program', 'active', 'sequence', 8, '2026-11-01');
insert into public.program_days (id, program_id, position, name)
values ('fbfbfbfb-0000-0000-0000-000000000001', 'fafafafa-0000-0000-0000-000000000001', 0, 'Day A');
insert into public.program_exercises (program_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds)
values ('fbfbfbfb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 0, 3, 8, 12, 90);

-- Workouts for A: an older completed one, a newer completed one, an
-- in-progress one and a discarded one. Plus a completed workout for B.
insert into public.workouts (id, user_id, day_name, status, started_at, ended_at) values
  ('abababab-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Old', 'completed', '2026-11-01 10:00+00', '2026-11-01 11:00+00'),
  ('abababab-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'New', 'completed', '2026-11-10 10:00+00', '2026-11-10 11:00+00'),
  ('abababab-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Open', 'in_progress', '2026-11-20 10:00+00', null),
  ('abababab-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'Tossed', 'discarded', '2026-11-21 10:00+00', '2026-11-21 10:05+00'),
  ('abababab-0000-0000-0000-00000000000b', '22222222-2222-2222-2222-222222222222', 'B', 'completed', '2026-11-25 10:00+00', '2026-11-25 11:00+00');

insert into public.workout_exercises (workout_id, exercise_id, exercise_name, position, status, swapped_from_exercise_id) values
  -- old: bench press done, A Logged done (replacing A Swapped Out)
  ('abababab-0000-0000-0000-000000000001', '20000000-0000-0000-0001-000000000001', 'Barbell Bench Press', 0, 'done', null),
  ('abababab-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002', 'A Logged', 1, 'done', 'eeeeeeee-0000-0000-0000-000000000004'),
  -- new: A Logged done again, bench press skipped
  ('abababab-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000002', 'A Logged', 0, 'done', null),
  ('abababab-0000-0000-0000-000000000002', '20000000-0000-0000-0001-000000000002', 'Skipped One', 1, 'skipped', null),
  -- not completed: must not count
  ('abababab-0000-0000-0000-000000000003', '20000000-0000-0000-0001-000000000003', 'In Progress One', 0, 'done', null),
  ('abababab-0000-0000-0000-000000000004', '20000000-0000-0000-0001-000000000004', 'Discarded One', 0, 'done', null),
  -- B's workout
  ('abababab-0000-0000-0000-00000000000b', 'eeeeeeee-0000-0000-0000-00000000000b', 'B Custom', 0, 'done', null);

-- ===========================================================================
-- As user A
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- ---------------------------------------------------------------------------
-- recent_exercises
-- ---------------------------------------------------------------------------
select results_eq(
  $$select exercise_id from public.recent_exercises()$$,
  $$values ('eeeeeeee-0000-0000-0000-000000000002'::uuid), ('20000000-0000-0000-0001-000000000001'::uuid)$$,
  'recent_exercises: own completed workouts, done only, newest first, one row each'
);
select is(
  (select last_used_at from public.recent_exercises() where exercise_id = 'eeeeeeee-0000-0000-0000-000000000002'),
  '2026-11-10 10:00+00'::timestamptz,
  'recent_exercises: last_used_at is the latest workout start'
);
select is(
  (select count(*)::int from public.recent_exercises(1)),
  1,
  'recent_exercises respects the limit'
);

-- ---------------------------------------------------------------------------
-- tracking_type lock
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.exercises set tracking_type = 'time' where id = 'eeeeeeee-0000-0000-0000-000000000002'$$,
  'GL001', null, 'tracking_type is locked once logged'
);
select lives_ok(
  $$update public.exercises set name = 'A Logged Renamed', equipment = 'cable' where id = 'eeeeeeee-0000-0000-0000-000000000002'$$,
  'other fields of a logged exercise can still change'
);
select lives_ok(
  $$update public.exercises set tracking_type = 'time' where id = 'eeeeeeee-0000-0000-0000-000000000004'$$,
  'swapped-from only exercise can change tracking_type'
);
select lives_ok(
  $$update public.exercises set tracking_type = 'bodyweight_reps' where id = 'eeeeeeee-0000-0000-0000-000000000001'$$,
  'unused exercise can change tracking_type'
);

-- ---------------------------------------------------------------------------
-- Duplicate names
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.exercises (name, muscle_group_id) values ('  a unused ', '10000000-0000-0000-0000-000000000001')$$,
  '23505', null, 'duplicate custom name (case/space-insensitive) rejected'
);
select lives_ok(
  $$insert into public.exercises (id, name, muscle_group_id) values ('eeeeeeee-0000-0000-0000-000000000005', 'Barbell Bench Press', '10000000-0000-0000-0000-000000000001')$$,
  'custom exercise may reuse a premade name'
);

-- ---------------------------------------------------------------------------
-- delete_custom_exercise
-- ---------------------------------------------------------------------------
select is(public.delete_custom_exercise('eeeeeeee-0000-0000-0000-000000000001'), 'deleted', 'unused exercise is deleted');
select is((select count(*)::int from public.exercises where id = 'eeeeeeee-0000-0000-0000-000000000001'), 0, 'deleted exercise is gone');
select is((select count(*)::int from public.exercise_notes where exercise_id = 'eeeeeeee-0000-0000-0000-000000000001'), 0, 'its note is gone too');

select is(public.delete_custom_exercise('eeeeeeee-0000-0000-0000-000000000002'), 'archived', 'logged exercise is archived');
select ok((select archived_at is not null from public.exercises where id = 'eeeeeeee-0000-0000-0000-000000000002'), 'archived_at set');
select is((select count(*)::int from public.exercise_notes where exercise_id = 'eeeeeeee-0000-0000-0000-000000000002'), 1, 'archived exercise keeps its note');
select is((select count(*)::int from public.workout_exercises where exercise_id = 'eeeeeeee-0000-0000-0000-000000000002'), 2, 'history untouched');
select is(public.delete_custom_exercise('eeeeeeee-0000-0000-0000-000000000002'), 'archived', 'archiving twice is harmless');

select is(public.delete_custom_exercise('eeeeeeee-0000-0000-0000-000000000003'), 'archived', 'exercise in a program is archived');
select is(public.delete_custom_exercise('eeeeeeee-0000-0000-0000-000000000004'), 'archived', 'swapped-from exercise is archived');

select lives_ok(
  $$insert into public.exercises (name, muscle_group_id) values ('A Logged Renamed', '10000000-0000-0000-0000-000000000001')$$,
  'archived name can be reused'
);

select throws_ok(
  $$select public.delete_custom_exercise('20000000-0000-0000-0001-000000000001')$$,
  'P0002', null, 'premade exercise cannot be deleted'
);
select throws_ok(
  $$select public.delete_custom_exercise('eeeeeeee-0000-0000-0000-00000000000b')$$,
  'P0002', null, 'another user''s exercise cannot be deleted'
);

-- ===========================================================================
-- As user B
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select results_eq(
  $$select exercise_id from public.recent_exercises()$$,
  $$values ('eeeeeeee-0000-0000-0000-00000000000b'::uuid)$$,
  'B sees only their own recent exercises'
);

reset role;
select is((select count(*)::int from public.exercises where id = 'eeeeeeee-0000-0000-0000-00000000000b'), 1, 'B''s exercise untouched');

-- ===========================================================================
-- Anon has no access
-- ===========================================================================
select ok(not has_function_privilege('anon', 'public.delete_custom_exercise(uuid)', 'execute'), 'anon cannot delete exercises');
select ok(not has_function_privilege('anon', 'public.recent_exercises(integer)', 'execute'), 'anon cannot read recent exercises');

select * from finish();
rollback;
