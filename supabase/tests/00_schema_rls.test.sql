-- Phase 0 database tests: RLS, profile trigger, constraints, cascade.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Schema shape
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_tables where schemaname = 'public'),
  14,
  'public schema has the 14 spec tables'
);
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'RLS is enabled on every public table'
);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres). Users A and B; premade + custom exercises; a tiny
-- premade template. Real seed data is phase 2.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

insert into public.muscle_groups (id, slug, name, sort_order)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'test-chest', 'Test Chest', 1);

insert into public.exercises (id, user_id, name, muscle_group_id, equipment, tracking_type) values
  ('eeeeeeee-0000-0000-0000-000000000001', null, 'Test Bench Press', 'aaaaaaaa-0000-0000-0000-000000000001', 'barbell', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'A Custom Press', 'aaaaaaaa-0000-0000-0000-000000000001', 'machine', 'weight_reps'),
  ('eeeeeeee-0000-0000-0000-00000000000b', '22222222-2222-2222-2222-222222222222', 'B Custom Press', 'aaaaaaaa-0000-0000-0000-000000000001', 'machine', 'weight_reps');

insert into public.split_templates (id, user_id, slug, name, default_weeks)
values ('cccccccc-0000-0000-0000-000000000001', null, 'test-split', 'Test Split', 8);

insert into public.template_days (id, template_id, position, name, default_weekday) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 0, 'Day A', 1),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 1, 'Day B', 4);

insert into public.template_exercises (template_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds, set_progression) values
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 0, 3, 8, 12, 90,
   '[{"from_week":1,"sets":3},{"from_week":4,"sets":4}]'),
  ('dddddddd-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', 0, 4, 5, 8, 150, null);

-- ---------------------------------------------------------------------------
-- Profile trigger
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from public.profiles
   where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')),
  2,
  'trigger created a profile for each new auth user'
);
select ok(
  (select unit = 'kg' and default_rest_seconds = 90 and weight_step = 2.5
          and not show_rir and not show_set_type and keep_awake
          and timer_alert = 'both' and theme = 'system'
   from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'profile has the spec defaults'
);

-- ---------------------------------------------------------------------------
-- Constraints
-- ---------------------------------------------------------------------------
select ok(private.is_valid_set_progression('[{"from_week":1,"sets":3},{"from_week":4,"sets":4}]'), 'valid progression accepted');
select ok(private.is_valid_set_progression(null), 'null progression accepted');
select ok(not private.is_valid_set_progression('[]'), 'empty progression rejected');
select ok(not private.is_valid_set_progression('[{"from_week":4,"sets":3},{"from_week":2,"sets":4}]'), 'non-increasing weeks rejected');
select ok(not private.is_valid_set_progression('[{"from_week":1,"sets":2.5}]'), 'fractional sets rejected');
select ok(not private.is_valid_set_progression('[{"from_week":1,"sets":3,"x":1}]'), 'extra keys rejected');
select ok(not private.is_valid_set_progression('{"from_week":1,"sets":3}'), 'non-array rejected');

select throws_ok(
  $$update public.template_exercises set set_progression = '[{"from_week":0,"sets":3}]'
    where template_day_id = 'dddddddd-0000-0000-0000-000000000001'$$,
  '23514', null, 'check constraint rejects invalid set_progression'
);
select throws_ok(
  $$update public.template_exercises set rep_min = 12, rep_max = 8
    where template_day_id = 'dddddddd-0000-0000-0000-000000000001'$$,
  '23514', null, 'rep_min > rep_max rejected'
);

-- ===========================================================================
-- Act as user A
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'A sees only own profile');
select is((select count(*)::int from public.muscle_groups), 12, 'A can read muscle groups (11 seeded + fixture)');
select throws_ok(
  $$insert into public.muscle_groups (slug, name) values ('x', 'X')$$,
  '42501', null, 'A cannot insert muscle groups'
);

-- exercises: premade + own
select is((select count(*)::int from public.exercises where id::text like 'eeeeeeee-%'), 2, 'A sees premade + own fixture exercises only');
select is_empty(
  $$update public.exercises set name = 'Hacked' where id = 'eeeeeeee-0000-0000-0000-000000000001' returning id$$,
  'A cannot update a premade exercise'
);
select is_empty(
  $$delete from public.exercises where id = 'eeeeeeee-0000-0000-0000-000000000001' returning id$$,
  'A cannot delete a premade exercise'
);
select throws_ok(
  $$insert into public.exercises (user_id, name, muscle_group_id) values (null, 'Fake premade', 'aaaaaaaa-0000-0000-0000-000000000001')$$,
  '42501', null, 'A cannot create premade exercises'
);
select throws_ok(
  $$insert into public.exercises (user_id, name, muscle_group_id) values ('22222222-2222-2222-2222-222222222222', 'For B', 'aaaaaaaa-0000-0000-0000-000000000001')$$,
  '42501', null, 'A cannot create exercises for B'
);
select lives_ok(
  $$insert into public.exercises (name, muscle_group_id) values ('A Second Custom', 'aaaaaaaa-0000-0000-0000-000000000001')$$,
  'A can create a custom exercise (user_id defaults to auth.uid())'
);
select throws_ok(
  $$insert into public.exercises (name, muscle_group_id) values ('a second custom ', 'aaaaaaaa-0000-0000-0000-000000000001')$$,
  '23505', null, 'duplicate custom exercise name (case/space-insensitive) rejected'
);

-- exercise notes
select lives_ok(
  $$insert into public.exercise_notes (exercise_id, note) values ('eeeeeeee-0000-0000-0000-000000000001', 'High bar')$$,
  'A can note a premade exercise'
);
select throws_ok(
  $$insert into public.exercise_notes (exercise_id, note) values ('eeeeeeee-0000-0000-0000-00000000000b', 'Spy')$$,
  '42501', null, 'A cannot note B''s custom exercise'
);

-- templates
select is((select count(*)::int from public.split_templates where id = 'cccccccc-0000-0000-0000-000000000001'), 1, 'A sees the premade fixture template');
select is((select count(*)::int from public.template_days where template_id = 'cccccccc-0000-0000-0000-000000000001'), 2, 'A sees premade fixture template days');
select is((select count(*)::int from public.template_exercises where template_day_id::text like 'dddddddd-%'), 2, 'A sees premade fixture template exercises');
select is_empty(
  $$update public.template_days set name = 'Hacked' returning id$$,
  'A cannot edit premade template days'
);
select throws_ok(
  $$insert into public.template_days (template_id, position, name) values ('cccccccc-0000-0000-0000-000000000001', 5, 'Extra')$$,
  '42501', null, 'A cannot add days to a premade template'
);

-- programs + workouts (via RPC so later tests have data)
select lives_ok(
  $$select public.start_program('cccccccc-0000-0000-0000-000000000001', 'fixed_weekdays', 8, '2026-12-01')$$,
  'A can start a program from a premade template'
);
select throws_ok(
  $$insert into public.program_exercises (program_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds)
    select id, 'eeeeeeee-0000-0000-0000-00000000000b', 9, 3, 8, 12, 90 from public.program_days limit 1$$,
  '42501', null, 'A cannot add B''s custom exercise to a program'
);

insert into public.workouts (id, program_id, program_day_id, day_name, program_week, started_at)
select 'ffffffff-0000-0000-0000-000000000001', p.id, d.id, d.name, 1, '2026-12-01 10:00+00'
from public.programs p join public.program_days d on d.program_id = p.id
where d.position = 0;

insert into public.workout_exercises (id, workout_id, exercise_id, exercise_name, position, planned_sets, rep_min, rep_max, rest_seconds)
values ('ffffffff-0000-0000-0000-0000000000e1', 'ffffffff-0000-0000-0000-000000000001',
        'eeeeeeee-0000-0000-0000-00000000000a', 'A Custom Press', 0, 3, 8, 12, 90);

select lives_ok(
  $$insert into public.workout_sets (workout_exercise_id, set_number, weight_kg, reps, failed_last_rep, reps_uncertain)
    values ('ffffffff-0000-0000-0000-0000000000e1', 1, 60, 10, true, true)$$,
  'A can log a "10f?" set'
);
select throws_ok(
  $$insert into public.workout_sets (workout_exercise_id, set_number, reps, failed_last_rep)
    values ('ffffffff-0000-0000-0000-0000000000e1', 2, 0, true)$$,
  '23514', null, 'failed_last_rep requires reps >= 1'
);
select throws_ok(
  $$insert into public.workout_exercises (workout_id, exercise_id, exercise_name, position)
    values ('ffffffff-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-00000000000b', 'B Custom Press', 1)$$,
  '42501', null, 'A cannot log B''s custom exercise'
);
select throws_ok(
  $$update public.workouts set status = 'completed' where id = 'ffffffff-0000-0000-0000-000000000001'$$,
  '23514', null, 'completed workout requires ended_at'
);

-- Exercise FKs are deferred to commit; force the check now.
set constraints all immediate;
select throws_ok(
  $$delete from public.exercises where id = 'eeeeeeee-0000-0000-0000-00000000000a'$$,
  '23503', null, 'a custom exercise with history cannot be hard-deleted'
);
set constraints all deferred;

-- ===========================================================================
-- Act as user B: sees none of A's data, can't touch it
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'B sees only own profile');
select is((select count(*)::int from public.exercises where id::text like 'eeeeeeee-%'), 2, 'B sees premade + own fixture exercises only');
select is((select count(*)::int from public.exercise_notes), 0, 'B sees no notes of A');
select is((select count(*)::int from public.programs), 0, 'B sees no programs of A');
select is((select count(*)::int from public.program_days), 0, 'B sees no program days of A');
select is((select count(*)::int from public.program_exercises), 0, 'B sees no program exercises of A');
select is((select count(*)::int from public.workouts), 0, 'B sees no workouts of A');
select is((select count(*)::int from public.workout_exercises), 0, 'B sees no workout exercises of A');
select is((select count(*)::int from public.workout_sets), 0, 'B sees no workout sets of A');
select is_empty(
  $$update public.profiles set unit = 'lb' where id = '11111111-1111-1111-1111-111111111111' returning id$$,
  'B cannot update A''s profile'
);
select is_empty(
  $$delete from public.workouts where id = 'ffffffff-0000-0000-0000-000000000001' returning id$$,
  'B cannot delete A''s workout'
);
select throws_ok(
  $$insert into public.workout_sets (workout_exercise_id, set_number, reps)
    values ('ffffffff-0000-0000-0000-0000000000e1', 9, 5)$$,
  '42501', null, 'B cannot add sets to A''s workout'
);
select throws_ok(
  $$insert into public.workouts (user_id, day_name) values ('11111111-1111-1111-1111-111111111111', 'Fake')$$,
  '42501', null, 'B cannot create a workout for A'
);

-- ===========================================================================
-- anon: no access at all
-- ===========================================================================
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok($$select 1 from public.exercises$$, '42501', null, 'anon cannot read exercises');
select throws_ok($$select 1 from public.muscle_groups$$, '42501', null, 'anon cannot read muscle groups');
select throws_ok($$select 1 from public.profiles$$, '42501', null, 'anon cannot read profiles');
select throws_ok(
  $$select public.start_program('cccccccc-0000-0000-0000-000000000001', 'sequence', 8, null)$$,
  '42501', null, 'anon cannot call RPCs'
);

-- ===========================================================================
-- Account deletion cascades everything (even with a logged custom exercise)
-- ===========================================================================
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select lives_ok($$set constraints all immediate$$, 'cascade: deferred FK checks pass (as they would at commit)');

select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 0, 'cascade: profile gone');
select is((select count(*)::int from public.exercises where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'cascade: custom exercises gone');
select is((select count(*)::int from public.exercise_notes where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'cascade: notes gone');
select is((select count(*)::int from public.programs where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'cascade: programs gone');
select is((select count(*)::int from public.program_days), 0, 'cascade: program days gone');
select is((select count(*)::int from public.workouts where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'cascade: workouts gone');
select is((select count(*)::int from public.workout_sets), 0, 'cascade: workout sets gone');
select is((select count(*)::int from public.exercises where user_id is null), 91, 'premade exercises untouched (90 seeded + fixture)');
select is((select count(*)::int from public.exercises where user_id = '22222222-2222-2222-2222-222222222222'), 1, 'other users untouched');

select * from finish();
rollback;
