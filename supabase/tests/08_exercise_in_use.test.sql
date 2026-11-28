-- Phase 6 database tests: custom_exercise_in_use, archive and restore.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

insert into public.exercises (id, user_id, name, muscle_group_id, equipment, tracking_type) values
  ('eeeeeeee-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A Unused', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'A Logged', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'A Swapped From', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'A In Program', '10000000-0000-0000-0000-000000000001', 'cable', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-0000000000b1', '22222222-2222-2222-2222-222222222222', 'B Custom', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps');

insert into public.workouts (id, user_id, day_name, status, started_at, ended_at) values
  ('ffffffff-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Push A', 'completed', '2026-12-07 10:00+00', '2026-12-07 11:00+00');

insert into public.workout_exercises (id, workout_id, exercise_id, exercise_name, position, swapped_from_exercise_id) values
  ('ffffffff-1111-0000-0000-000000000001', 'ffffffff-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002', 'A Logged', 0, 'eeeeeeee-0000-0000-0000-000000000003');

insert into public.programs (id, user_id, name, status, schedule_mode, total_weeks, start_date) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-111111111111', 'A Program', 'active', 'sequence', 8, '2026-12-07');
insert into public.program_days (id, program_id, position, name) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000a1', 0, 'Day');
insert into public.program_exercises (program_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000004', 0, 3, 8, 12, 90);

select ok(
  not has_function_privilege('anon', 'public.custom_exercise_in_use(uuid)', 'execute'),
  'anon cannot execute custom_exercise_in_use'
);

-- ===========================================================================
-- As user A
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is(public.custom_exercise_in_use('eeeeeeee-0000-0000-0000-000000000001'), false, 'an unused exercise is not in use');
select is(public.custom_exercise_in_use('eeeeeeee-0000-0000-0000-000000000002'), true, 'a logged exercise is in use');
select is(public.custom_exercise_in_use('eeeeeeee-0000-0000-0000-000000000003'), true, 'an exercise swapped away from is in use');
select is(public.custom_exercise_in_use('eeeeeeee-0000-0000-0000-000000000004'), true, 'an exercise in a program is in use');

select throws_ok(
  $$select public.custom_exercise_in_use('20000000-0000-0000-0001-000000000001')$$,
  'P0002', null, 'premade exercises are not custom'
);
select throws_ok(
  $$select public.custom_exercise_in_use('eeeeeeee-0000-0000-0000-0000000000b1')$$,
  'P0002', null, 'A cannot check B''s exercise'
);

-- Archive and restore are updates of archived_at.
select lives_ok(
  $$update public.exercises set archived_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000002'$$,
  'A archives their exercise'
);
select lives_ok(
  $$insert into public.exercises (name, muscle_group_id) values ('A Logged', '10000000-0000-0000-0000-000000000001')$$,
  'the archived name can be reused'
);
select throws_ok(
  $$update public.exercises set archived_at = null where id = 'eeeeeeee-0000-0000-0000-000000000002'$$,
  '23505', null, 'restoring onto a name in use fails'
);
select is_empty(
  $$update public.exercises set archived_at = now() where id = 'eeeeeeee-0000-0000-0000-0000000000b1' returning id$$,
  'A cannot archive B''s exercise'
);
select is_empty(
  $$update public.exercises set archived_at = now() where id = '20000000-0000-0000-0001-000000000001' returning id$$,
  'A cannot archive a premade exercise'
);

select * from finish();
rollback;
