-- Phase 0 database tests: start / revert / duplicate / activate program RPCs.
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

insert into public.muscle_groups (id, slug, name, sort_order)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'test-chest', 'Test Chest', 1);

insert into public.exercises (id, user_id, name, muscle_group_id) values
  ('eeeeeeee-0000-0000-0000-000000000001', null, 'Test Bench Press', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-000000000002', null, 'Test Incline Press', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-000000000003', null, 'Test Cable Fly', 'aaaaaaaa-0000-0000-0000-000000000001');

insert into public.split_templates (id, user_id, slug, name, default_weeks)
values ('cccccccc-0000-0000-0000-000000000001', null, 'test-split', 'Test Split', 8);

insert into public.template_days (id, template_id, position, name, default_weekday) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 0, 'Day A', 1),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 1, 'Day B', 4);

insert into public.template_exercises (template_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds, set_progression) values
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 0, 4, 5, 8, 150, null),
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 1, 3, 12, 15, 75,
   '[{"from_week":1,"sets":3},{"from_week":4,"sets":4}]'),
  ('dddddddd-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000002', 0, 3, 8, 12, 90, null);

-- Helper: count A's rows (keeps assertions readable). Runs as postgres.
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

-- ===========================================================================
-- As user A
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- ---------------------------------------------------------------------------
-- start_program
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.start_program('cccccccc-0000-0000-0000-000000000001', 'fixed_weekdays', 8, '2026-12-01', array[1])$$,
  '22023', null, 'start_program rejects wrong weekday count'
);
select throws_ok(
  $$select public.start_program('cccccccc-0000-0000-0000-000000000001', 'fixed_weekdays', 8, '2026-12-01', array[1, 7])$$,
  '22023', null, 'start_program rejects weekday out of range'
);
select throws_ok(
  $$select public.start_program('cccccccc-0000-0000-0000-000000000001', 'fixed_weekdays', 8, '2026-12-01', array[2, 2])$$,
  '22023', null, 'start_program rejects duplicate weekdays in fixed mode'
);
select throws_ok(
  $$select public.start_program('cccccccc-0000-0000-0000-0000000000ff', 'sequence', 8, '2026-12-01')$$,
  'P0002', null, 'start_program rejects unknown template'
);

insert into ids values ('p1', public.start_program('cccccccc-0000-0000-0000-000000000001', 'fixed_weekdays', 8, '2026-12-01'));

select is(
  (select name || '|' || status || '|' || schedule_mode || '|' || total_weeks || '|' || start_date
   from public.programs where id = (select v from ids where k = 'p1')),
  'Test Split|active|fixed_weekdays|8|2026-12-01',
  'start_program creates an active program with the template name'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'p1')),
  array[1, 4]::smallint[],
  'null weekdays -> template defaults'
);
select is(
  (select count(*)::int from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'p1')),
  3,
  'all template exercises copied'
);
select is(
  (select pe.set_progression from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'p1') and pe.exercise_id = 'eeeeeeee-0000-0000-0000-000000000003'),
  '[{"from_week":1,"sets":3},{"from_week":4,"sets":4}]'::jsonb,
  'set_progression copied'
);

-- Log a workout against day A so we can prove history is untouched later.
insert into public.workouts (id, program_id, program_day_id, day_name, program_week, started_at)
select 'ffffffff-0000-0000-0000-000000000001', d.program_id, d.id, d.name, 1, '2026-12-01 10:00+00'
from public.program_days d where d.program_id = (select v from ids where k = 'p1') and d.position = 0;
insert into public.workout_exercises (id, workout_id, exercise_id, exercise_name, position, planned_sets, rep_min, rep_max, rest_seconds)
values ('ffffffff-0000-0000-0000-0000000000e1', 'ffffffff-0000-0000-0000-000000000001',
        'eeeeeeee-0000-0000-0000-000000000001', 'Bench Press', 0, 4, 5, 8, 150);
insert into public.workout_sets (workout_exercise_id, set_number, weight_kg, reps)
values ('ffffffff-0000-0000-0000-0000000000e1', 1, 80, 6);

-- Second start: the first program is auto-completed.
insert into ids values ('p2', public.start_program('cccccccc-0000-0000-0000-000000000001', 'fixed_weekdays', 10, '2027-01-04', array[2, 5], 'My Split'));

select is((select status::text from public.programs where id = (select v from ids where k = 'p1')), 'completed', 'previous active program completed');
select is((select count(*)::int from public.programs where status = 'active'), 1, 'exactly one active program');
select is(
  (select name || '|' || total_weeks from public.programs where id = (select v from ids where k = 'p2')),
  'My Split|10',
  'custom name and weeks applied'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'p2')),
  array[2, 5]::smallint[],
  'explicit weekdays applied'
);
select throws_ok(
  $$update public.programs set status = 'active' where status = 'completed'$$,
  '23505', null, 'unique index blocks a second active program'
);

-- ---------------------------------------------------------------------------
-- revert_program
-- ---------------------------------------------------------------------------
-- Customize p2: rename day, remove an exercise, change sets, change weekday.
update public.program_days set name = 'Chest Day', weekday = 3
where program_id = (select v from ids where k = 'p2') and position = 0;
delete from public.program_exercises
where exercise_id = 'eeeeeeee-0000-0000-0000-000000000003'
  and program_day_id in (select id from public.program_days where program_id = (select v from ids where k = 'p2'));
update public.program_exercises set sets = 6
where program_day_id in (select id from public.program_days where program_id = (select v from ids where k = 'p2'));

select lives_ok(
  format('select public.revert_program(%L)', (select v from ids where k = 'p2')),
  'revert_program runs'
);
select is(
  (select array_agg(name order by position) from public.program_days where program_id = (select v from ids where k = 'p2')),
  array['Day A', 'Day B'],
  'revert restores day names'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'p2')),
  array[3, 5]::smallint[],
  'revert keeps the user''s weekdays'
);
select is(
  (select array_agg(pe.sets order by d.position, pe.position)
   from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'p2')),
  array[4, 3, 3],
  'revert restores exercises and set counts'
);

-- Revert p1 too (its day A has a logged workout).
select lives_ok(
  format('select public.revert_program(%L)', (select v from ids where k = 'p1')),
  'revert works on a program with logged workouts'
);
select ok(
  (select program_id = (select v from ids where k = 'p1') and program_day_id is null and day_name = 'Day A'
   from public.workouts where id = 'ffffffff-0000-0000-0000-000000000001'),
  'history untouched: workout keeps program + day name snapshot, day link set null'
);
select is(
  (select count(*)::int from public.workout_sets ws join public.workout_exercises we on we.id = ws.workout_exercise_id
   where we.workout_id = 'ffffffff-0000-0000-0000-000000000001'),
  1,
  'history untouched: logged sets still there'
);

-- Program built from scratch cannot be reverted.
insert into public.programs (id, name) values ('99999999-0000-0000-0000-000000000001', 'Scratch');
select throws_ok(
  $$select public.revert_program('99999999-0000-0000-0000-000000000001')$$,
  '22023', null, 'revert rejects a program without a template'
);

-- ---------------------------------------------------------------------------
-- duplicate_program
-- ---------------------------------------------------------------------------
update public.programs set notes = 'Some notes' where id = (select v from ids where k = 'p2');
update public.program_exercises set sets = 5
where position = 0
  and program_day_id in (select id from public.program_days where program_id = (select v from ids where k = 'p2') and position = 0);

insert into ids values ('dup', public.duplicate_program((select v from ids where k = 'p2'), 'My PPL – SLDL version'));

select is(
  (select name || '|' || status || '|' || coalesce(notes, '') || '|' || total_weeks
   from public.programs where id = (select v from ids where k = 'dup')),
  'My PPL – SLDL version|saved|Some notes|10',
  'duplicate is saved with name, notes and weeks'
);
select is(
  (select array_agg(pe.sets order by d.position, pe.position)
   from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'dup')),
  array[5, 3, 3],
  'duplicate deep-copies the customized exercises'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'dup')),
  array[3, 5]::smallint[],
  'duplicate copies weekdays'
);
select is((select status::text from public.programs where id = (select v from ids where k = 'p2')), 'active', 'source stays active');

-- ---------------------------------------------------------------------------
-- activate_program
-- ---------------------------------------------------------------------------
select lives_ok(
  format('select public.activate_program(%L, %L)', (select v from ids where k = 'dup'), '2027-03-01'),
  'activate_program runs'
);
select is((select status::text from public.programs where id = (select v from ids where k = 'p2')), 'completed', 'old active program completed');
select is(
  (select status || '|' || start_date from public.programs where id = (select v from ids where k = 'dup')),
  'active|2027-03-01',
  'program activated with new start date'
);
select is((select count(*)::int from public.programs where status = 'active'), 1, 'still exactly one active program');
select lives_ok(
  format('select public.activate_program(%L)', (select v from ids where k = 'dup')),
  'activating the already-active program is a no-op'
);

-- ===========================================================================
-- As user B: cannot use RPCs on A's programs
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select throws_ok(
  format('select public.revert_program(%L)', (select v from ids where k = 'p2')),
  'P0002', null, 'B cannot revert A''s program'
);
select throws_ok(
  format('select public.duplicate_program(%L, %L)', (select v from ids where k = 'p2'), 'Stolen'),
  'P0002', null, 'B cannot duplicate A''s program'
);
select throws_ok(
  format('select public.activate_program(%L)', (select v from ids where k = 'p2')),
  'P0002', null, 'B cannot activate A''s program'
);
select lives_ok(
  $$select public.start_program('cccccccc-0000-0000-0000-000000000001', 'sequence', 6, null)$$,
  'B can start their own program while A has one active'
);
select is((select count(*)::int from public.programs), 1, 'B sees only their own program');

reset role;
select is(
  (select count(*)::int from public.programs where status = 'active'),
  2,
  'one active program per user (A and B)'
);

select * from finish();
rollback;
