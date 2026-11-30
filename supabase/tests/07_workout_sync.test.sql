-- Phase 6 database tests: sync_workout and program_last_sets.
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

insert into public.programs (id, user_id, name, status, schedule_mode, total_weeks, start_date) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-111111111111', 'A Program', 'active', 'fixed_weekdays', 8, '2026-12-07'),
  ('aaaaaaaa-0000-0000-0000-0000000000a2', '11111111-1111-1111-1111-111111111111', 'A Old', 'saved', 'sequence', 8, '2026-12-07'),
  ('bbbbbbbb-0000-0000-0000-0000000000b1', '22222222-2222-2222-2222-222222222222', 'B Program', 'active', 'fixed_weekdays', 8, '2026-12-07');

insert into public.program_days (id, program_id, position, name, weekday) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000a1', 0, 'Push A', 1),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000a2', 0, 'Old Day', null),
  ('bbbbbbbb-1111-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-0000000000b1', 0, 'B Day', 1);

-- B's custom exercise: A must not be able to log it.
insert into public.exercises (id, user_id, name, muscle_group_id, equipment, tracking_type) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', '22222222-2222-2222-2222-222222222222', 'B Custom', '10000000-0000-0000-0000-000000000001', 'machine', 'weight_reps');

-- A payload builder, so each test only states what differs.
create function pg_temp.workout(
  p_id uuid,
  p_started_at timestamptz,
  p_program_id uuid default 'aaaaaaaa-0000-0000-0000-0000000000a1',
  p_program_day_id uuid default 'aaaaaaaa-1111-0000-0000-000000000001',
  p_exercises jsonb default null
) returns jsonb language sql as $$
  select jsonb_build_object(
    'id', p_id,
    'program_id', p_program_id,
    'program_day_id', p_program_day_id,
    'day_name', 'Push A',
    'program_week', 1,
    'status', 'completed',
    'started_at', p_started_at,
    'ended_at', p_started_at + interval '1 hour',
    'exercises', coalesce(p_exercises, '[]'::jsonb)
  );
$$;

grant execute on function pg_temp.workout(uuid, timestamptz, uuid, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------
select has_function('public', 'sync_workout', array['jsonb'], 'sync_workout exists');
select has_function('public', 'program_last_sets', array['uuid'], 'program_last_sets exists');
select ok(
  not has_function_privilege('anon', 'public.sync_workout(jsonb)', 'execute'),
  'anon cannot execute sync_workout'
);
select ok(
  not has_function_privilege('anon', 'public.program_last_sets(uuid)', 'execute'),
  'anon cannot execute program_last_sets'
);
select ok(
  has_function_privilege('authenticated', 'public.sync_workout(jsonb)', 'execute'),
  'authenticated can execute sync_workout'
);

-- ===========================================================================
-- As user A
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- First session: bench 3 sets (one not completed), fly skipped.
select lives_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-000000000001', '2026-12-07 10:00+00',
    p_exercises => '[
      {"id":"ffffffff-1111-0000-0000-000000000001","exercise_id":"20000000-0000-0000-0001-000000000001",
       "exercise_name":"Barbell Bench Press","position":0,"status":"done","planned_sets":3,
       "rep_min":5,"rep_max":8,"rest_seconds":150,
       "sets":[
         {"id":"ffffffff-2222-0000-0000-000000000001","set_number":1,"weight_kg":80,"reps":8,"completed_at":"2026-12-07 10:05+00"},
         {"id":"ffffffff-2222-0000-0000-000000000002","set_number":2,"weight_kg":80,"reps":8,"failed_last_rep":true,"completed_at":"2026-12-07 10:10+00"},
         {"id":"ffffffff-2222-0000-0000-000000000003","set_number":3,"weight_kg":80,"reps":7,"completed_at":null}
       ]},
      {"id":"ffffffff-1111-0000-0000-000000000002","exercise_id":"20000000-0000-0000-0001-000000000002",
       "exercise_name":"Incline Barbell Bench Press","position":1,"status":"skipped","sets":[]}
    ]'::jsonb))$$,
  'A syncs a completed workout'
);

select is((select count(*)::int from public.workouts), 1, 'the workout row exists');
select is((select count(*)::int from public.workout_exercises), 2, 'both exercises exist');
select is((select count(*)::int from public.workout_sets), 3, 'all sets exist');
select is(
  (select failed_last_rep from public.workout_sets where id = 'ffffffff-2222-0000-0000-000000000002'),
  true, 'the failed marker is stored'
);
select is(
  (select user_id from public.workouts where id = 'ffffffff-0000-0000-0000-000000000001'),
  '11111111-1111-1111-1111-111111111111'::uuid, 'the workout belongs to the caller'
);

-- Replay (lost response): no-op, no duplicates, no error.
select lives_ok(
  $$select public.sync_workout(pg_temp.workout('ffffffff-0000-0000-0000-000000000001', '2026-12-07 10:00+00'))$$,
  'syncing the same workout again is a no-op'
);
select is((select count(*)::int from public.workout_exercises), 2, 'replay adds no exercises');

-- Second, newer session of the bench.
select lives_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-000000000002', '2026-12-14 10:00+00',
    p_exercises => '[
      {"id":"ffffffff-1111-0000-0000-000000000003","exercise_id":"20000000-0000-0000-0001-000000000001",
       "exercise_name":"Barbell Bench Press","position":0,"status":"done",
       "sets":[
         {"id":"ffffffff-2222-0000-0000-000000000004","set_number":1,"weight_kg":82.5,"reps":8,"reps_uncertain":true,"completed_at":"2026-12-14 10:05+00"}
       ]}
    ]'::jsonb))$$,
  'A syncs a newer workout'
);

select results_eq(
  $$select exercise_id, set_number, weight_kg, reps_uncertain
    from public.program_last_sets('aaaaaaaa-0000-0000-0000-0000000000a1')$$,
  $$values ('20000000-0000-0000-0001-000000000001'::uuid, 1, 82.5::numeric, true)$$,
  'program_last_sets returns only the newest session, and no skipped exercises'
);

-- Deleted program day / program: references become null, the snapshot stays.
select lives_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-000000000003', '2026-12-15 10:00+00',
    p_program_day_id => 'aaaaaaaa-1111-0000-0000-0000000000ff'))$$,
  'a deleted program day does not block the sync'
);
select is(
  (select program_day_id from public.workouts where id = 'ffffffff-0000-0000-0000-000000000003'),
  null::uuid, 'the missing day becomes null'
);
select is(
  (select program_id from public.workouts where id = 'ffffffff-0000-0000-0000-000000000003'),
  'aaaaaaaa-0000-0000-0000-0000000000a1'::uuid, 'the program is kept'
);

select lives_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-000000000004', '2026-12-16 10:00+00',
    p_program_id => 'aaaaaaaa-0000-0000-0000-0000000000ff'))$$,
  'a deleted program does not block the sync'
);
select is(
  (select row(program_id, program_day_id)::text from public.workouts where id = 'ffffffff-0000-0000-0000-000000000004'),
  '(,)', 'program and day become null when the program is gone'
);

select lives_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-000000000005', '2026-12-16 11:00+00',
    p_program_day_id => 'aaaaaaaa-1111-0000-0000-000000000002'))$$,
  'a day from another program is dropped'
);
select is(
  (select program_day_id from public.workouts where id = 'ffffffff-0000-0000-0000-000000000005'),
  null::uuid, 'the day must belong to the workout''s program'
);

-- Someone else's program and custom exercise.
select lives_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-000000000006', '2026-12-16 12:00+00',
    p_program_id => 'bbbbbbbb-0000-0000-0000-0000000000b1',
    p_program_day_id => 'bbbbbbbb-1111-0000-0000-000000000001'))$$,
  'B''s program is invisible to A, so it is dropped'
);
select is(
  (select program_id from public.workouts where id = 'ffffffff-0000-0000-0000-000000000006'),
  null::uuid, 'A''s workout never points at B''s program'
);

select throws_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-000000000007', '2026-12-16 13:00+00',
    p_exercises => '[{"id":"ffffffff-1111-0000-0000-000000000007","exercise_id":"eeeeeeee-0000-0000-0000-0000000000b1",
      "exercise_name":"B Custom","position":0,"status":"done","sets":[]}]'::jsonb))$$,
  '42501', null, 'A cannot log B''s custom exercise'
);

-- Validation.
select throws_ok(
  $$select public.sync_workout(pg_temp.workout('ffffffff-0000-0000-0000-000000000008', '2026-12-16 14:00+00') - 'ended_at')$$,
  '23514', null, 'a completed workout needs an end time'
);
select throws_ok(
  $$select public.sync_workout(jsonb_set(
    pg_temp.workout('ffffffff-0000-0000-0000-000000000009', '2026-12-16 15:00+00'),
    '{status}', '"in_progress"'))$$,
  '22023', null, 'only completed workouts can be synced'
);
select throws_ok(
  $$select public.sync_workout(pg_temp.workout(
    'ffffffff-0000-0000-0000-00000000000a', '2026-12-16 16:00+00',
    p_exercises => '[{"id":"ffffffff-1111-0000-0000-00000000000a","exercise_id":"20000000-0000-0000-0001-000000000001",
      "exercise_name":"Barbell Bench Press","position":0,"status":"done",
      "sets":[{"id":"ffffffff-2222-0000-0000-00000000000a","set_number":1,"reps":0,"failed_last_rep":true}]}]'::jsonb))$$,
  '23514', null, 'a failed rep needs at least one rep'
);
select is(
  (select count(*)::int from public.workouts where id = 'ffffffff-0000-0000-0000-00000000000a'),
  0, 'a failed sync leaves nothing behind'
);

-- ===========================================================================
-- As user B
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is_empty(
  $$select * from public.program_last_sets('aaaaaaaa-0000-0000-0000-0000000000a1')$$,
  'B cannot read A''s last sets'
);
select throws_ok(
  $$select public.sync_workout(pg_temp.workout('ffffffff-0000-0000-0000-000000000001', '2026-12-07 10:00+00', null, null))$$,
  '23505', null, 'B cannot overwrite A''s workout id'
);

-- ===========================================================================
-- As anon
-- ===========================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$select public.sync_workout('{}'::jsonb)$$,
  '42501', null, 'anon cannot sync'
);

select * from finish();
rollback;
