-- Phase 4 database tests: reorder RPCs, set_program_schedule, program delete
-- policy, and "history is never rewritten" across every program edit.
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
  ('eeeeeeee-0000-0000-0000-000000000003', null, 'Test Cable Fly', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-000000000004', null, 'Test Dips', 'aaaaaaaa-0000-0000-0000-000000000001');

-- Premade split.
insert into public.split_templates (id, user_id, slug, name, default_weeks)
values ('cccccccc-0000-0000-0000-000000000001', null, 'test-split', 'Test Split', 8);

insert into public.template_days (id, template_id, position, name, default_weekday) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 0, 'Day A', 1),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 1, 'Day B', 4);

insert into public.template_exercises (id, template_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds) values
  ('dddddddd-1111-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 0, 4, 5, 8, 150),
  ('dddddddd-1111-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 1, 3, 12, 15, 75),
  ('dddddddd-1111-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000004', 2, 3, 8, 12, 90),
  ('dddddddd-1111-0000-0000-000000000004', 'dddddddd-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000002', 0, 3, 8, 12, 90);

-- A's custom split.
insert into public.split_templates (id, user_id, name, default_weeks)
values ('cccccccc-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-111111111111', 'A Split', 6);

insert into public.template_days (id, template_id, position, name, default_weekday) values
  ('dddddddd-0000-0000-0000-0000000000a1', 'cccccccc-0000-0000-0000-0000000000a1', 0, 'Upper', 1),
  ('dddddddd-0000-0000-0000-0000000000a2', 'cccccccc-0000-0000-0000-0000000000a1', 1, 'Lower', 3),
  ('dddddddd-0000-0000-0000-0000000000a3', 'cccccccc-0000-0000-0000-0000000000a1', 2, 'Arms', 5);

insert into public.template_exercises (id, template_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds) values
  ('dddddddd-2222-0000-0000-000000000001', 'dddddddd-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-000000000001', 0, 3, 5, 8, 150),
  ('dddddddd-2222-0000-0000-000000000002', 'dddddddd-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-000000000002', 1, 3, 8, 12, 90);

create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

-- Snapshot of logged history. program_id / program_day_id are links, not
-- snapshots (they may become null); everything else must never change.
create temp view history_snapshot as
select md5(coalesce(string_agg(row_text, '|' order by row_text), '')) as hash
from (
  select format('w:%s:%s:%s:%s:%s:%s:%s', w.id, w.day_name, w.program_week, w.status, w.started_at, w.ended_at, w.notes) as row_text
  from public.workouts w
  union all
  select format('we:%s', row_to_json(we)::text) from public.workout_exercises we
  union all
  select format('ws:%s', row_to_json(ws)::text) from public.workout_sets ws
) rows;
grant select on history_snapshot to authenticated;

create temp table snapshots (k text primary key, hash text);
grant all on snapshots to authenticated;

-- ===========================================================================
-- As user A
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

insert into ids values ('p1', public.start_program('cccccccc-0000-0000-0000-000000000001', 'fixed_weekdays', 8, '2026-12-01'));
insert into ids select 'p1d0', id from public.program_days where program_id = (select v from ids where k = 'p1') and position = 0;
insert into ids select 'p1d1', id from public.program_days where program_id = (select v from ids where k = 'p1') and position = 1;
insert into ids select 'p1e' || position, id from public.program_exercises where program_day_id = (select v from ids where k = 'p1d0');

-- Log a completed workout against day A.
insert into public.workouts (id, program_id, program_day_id, day_name, program_week, status, started_at, ended_at)
values ('ffffffff-0000-0000-0000-000000000001', (select v from ids where k = 'p1'), (select v from ids where k = 'p1d0'),
        'Day A', 1, 'completed', '2026-12-01 10:00+00', '2026-12-01 11:00+00');
insert into public.workout_exercises (id, workout_id, exercise_id, exercise_name, position, planned_sets, rep_min, rep_max, rest_seconds) values
  ('ffffffff-0000-0000-0000-0000000000e1', 'ffffffff-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'Test Bench Press', 0, 4, 5, 8, 150),
  ('ffffffff-0000-0000-0000-0000000000e2', 'ffffffff-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 'Test Cable Fly', 1, 3, 12, 15, 75);
insert into public.workout_sets (workout_exercise_id, set_number, weight_kg, reps, failed_last_rep, reps_uncertain) values
  ('ffffffff-0000-0000-0000-0000000000e1', 1, 80, 6, false, false),
  ('ffffffff-0000-0000-0000-0000000000e1', 2, 80, 6, true, false),
  ('ffffffff-0000-0000-0000-0000000000e2', 1, 20, 12, false, true);

insert into snapshots select 'before', hash from history_snapshot;

-- ---------------------------------------------------------------------------
-- reorder_program_exercises
-- ---------------------------------------------------------------------------
select lives_ok(
  format('select public.reorder_program_exercises(%L, array[%L, %L, %L]::uuid[])',
    (select v from ids where k = 'p1d0'),
    (select v from ids where k = 'p1e2'), (select v from ids where k = 'p1e0'), (select v from ids where k = 'p1e1')),
  'reorder_program_exercises works'
);
select is(
  (select array_agg(exercise_id order by position) from public.program_exercises where program_day_id = (select v from ids where k = 'p1d0')),
  array['eeeeeeee-0000-0000-0000-000000000004', 'eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003']::uuid[],
  'exercises follow the new order'
);
select is(
  (select array_agg(position order by position) from public.program_exercises where program_day_id = (select v from ids where k = 'p1d0')),
  array[0, 1, 2],
  'positions are 0-based and contiguous'
);
select throws_ok(
  format('select public.reorder_program_exercises(%L, array[%L, %L]::uuid[])',
    (select v from ids where k = 'p1d0'), (select v from ids where k = 'p1e2'), (select v from ids where k = 'p1e0')),
  '22023', null, 'reorder rejects a missing id'
);
select throws_ok(
  format('select public.reorder_program_exercises(%L, array[%L, %L, %L]::uuid[])',
    (select v from ids where k = 'p1d0'),
    (select v from ids where k = 'p1e2'), (select v from ids where k = 'p1e2'), (select v from ids where k = 'p1e1')),
  '22023', null, 'reorder rejects a duplicate id'
);
select throws_ok(
  format('select public.reorder_program_exercises(%L, array[%L, %L, %L]::uuid[])',
    (select v from ids where k = 'p1d0'),
    (select v from ids where k = 'p1e2'), (select v from ids where k = 'p1e0'), 'dddddddd-1111-0000-0000-000000000004'),
  '22023', null, 'reorder rejects an id from somewhere else'
);
select throws_ok(
  $$select public.reorder_program_exercises('dddddddd-0000-0000-0000-0000000000ff', '{}'::uuid[])$$,
  'P0002', null, 'reorder rejects an unknown day'
);

-- ---------------------------------------------------------------------------
-- reorder_program_days
-- ---------------------------------------------------------------------------
select lives_ok(
  format('select public.reorder_program_days(%L, array[%L, %L]::uuid[])',
    (select v from ids where k = 'p1'), (select v from ids where k = 'p1d1'), (select v from ids where k = 'p1d0')),
  'reorder_program_days works'
);
select is(
  (select array_agg(name order by position) from public.program_days where program_id = (select v from ids where k = 'p1')),
  array['Day B', 'Day A'],
  'days follow the new order'
);
select throws_ok(
  format('select public.reorder_program_days(%L, array[%L]::uuid[])',
    (select v from ids where k = 'p1'), (select v from ids where k = 'p1d1')),
  '22023', null, 'reorder_program_days rejects a missing day'
);
-- Back to the original order for the schedule tests below.
select lives_ok(
  format('select public.reorder_program_days(%L, array[%L, %L]::uuid[])',
    (select v from ids where k = 'p1'), (select v from ids where k = 'p1d0'), (select v from ids where k = 'p1d1')),
  'reorder_program_days back'
);

-- ---------------------------------------------------------------------------
-- set_program_schedule
-- ---------------------------------------------------------------------------
select throws_ok(
  format('select public.set_program_schedule(%L, ''fixed_weekdays'', array[1])', (select v from ids where k = 'p1')),
  '22023', null, 'schedule rejects wrong weekday count'
);
select throws_ok(
  format('select public.set_program_schedule(%L, ''fixed_weekdays'', array[1, 7])', (select v from ids where k = 'p1')),
  '22023', null, 'schedule rejects weekday out of range'
);
select throws_ok(
  format('select public.set_program_schedule(%L, ''fixed_weekdays'', array[2, 2])', (select v from ids where k = 'p1')),
  '22023', null, 'schedule rejects duplicate weekdays in fixed mode'
);
select lives_ok(
  format('select public.set_program_schedule(%L, ''fixed_weekdays'', array[5, 0])', (select v from ids where k = 'p1')),
  'schedule accepts valid weekdays'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'p1')),
  array[5, 0]::smallint[],
  'weekdays applied in day order'
);
select lives_ok(
  format('select public.set_program_schedule(%L, ''sequence'', array[3, 3])', (select v from ids where k = 'p1')),
  'sequence mode allows repeated weekdays'
);
select is(
  (select schedule_mode::text from public.programs where id = (select v from ids where k = 'p1')),
  'sequence',
  'schedule mode changed'
);
select throws_ok(
  $$select public.set_program_schedule('cccccccc-0000-0000-0000-0000000000ff', 'sequence', '{}'::integer[])$$,
  'P0002', null, 'schedule rejects an unknown program'
);

-- ---------------------------------------------------------------------------
-- Customizing the program (plain table writes through RLS)
-- ---------------------------------------------------------------------------
update public.program_exercises set exercise_id = 'eeeeeeee-0000-0000-0000-000000000002'
where id = (select v from ids where k = 'p1e1');  -- swap Cable Fly -> Incline Press
update public.program_exercises set sets = 6, rep_min = 3, rep_max = 5, rest_seconds = 200,
  set_progression = '[{"from_week":1,"sets":3},{"from_week":5,"sets":5}]'
where id = (select v from ids where k = 'p1e0');
delete from public.program_exercises where id = (select v from ids where k = 'p1e2');
insert into public.program_exercises (program_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds)
values ((select v from ids where k = 'p1d0'), 'eeeeeeee-0000-0000-0000-000000000004', 10, 3, 8, 12, 90);
update public.program_days set name = 'Chest Day' where id = (select v from ids where k = 'p1d0');
update public.programs set notes = 'Felt strong', total_weeks = total_weeks + 2 where id = (select v from ids where k = 'p1');

select is(
  (select total_weeks from public.programs where id = (select v from ids where k = 'p1')),
  10,
  'extend adds weeks'
);
select is((select hash from history_snapshot), (select hash from snapshots where k = 'before'),
  'history untouched by swap, edit, remove, add, rename, notes and extend');

-- Duplicate, then revert the original (the "save a copy first" flow).
insert into ids values ('p1copy', public.duplicate_program((select v from ids where k = 'p1'), 'My copy'));
select lives_ok(
  format('select public.revert_program(%L)', (select v from ids where k = 'p1')),
  'revert after saving a copy'
);
select is(
  (select count(*)::int from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'p1copy') and pe.exercise_id = 'eeeeeeee-0000-0000-0000-000000000004'),
  1,
  'the saved copy keeps the customized version'
);
select is((select hash from history_snapshot), (select hash from snapshots where k = 'before'),
  'history untouched by duplicate and revert');

-- ---------------------------------------------------------------------------
-- Delete policy: only inactive programs
-- ---------------------------------------------------------------------------
delete from public.programs where id = (select v from ids where k = 'p1');
select is(
  (select count(*)::int from public.programs where id = (select v from ids where k = 'p1')),
  1,
  'the active program cannot be deleted'
);

-- Log a workout on the saved copy, then delete the copy.
insert into public.workouts (id, program_id, day_name, program_week, status, started_at, ended_at)
values ('ffffffff-0000-0000-0000-000000000002', (select v from ids where k = 'p1copy'),
        'Chest Day', 1, 'completed', '2026-12-03 10:00+00', '2026-12-03 11:00+00');
insert into snapshots select 'with-copy', hash from history_snapshot;

delete from public.programs where id = (select v from ids where k = 'p1copy');
select is(
  (select count(*)::int from public.programs where id = (select v from ids where k = 'p1copy')),
  0,
  'a saved program can be deleted'
);
select ok(
  (select program_id is null and day_name = 'Chest Day' from public.workouts where id = 'ffffffff-0000-0000-0000-000000000002'),
  'its workout stays, with the day name snapshot and no program link'
);
select is((select hash from history_snapshot), (select hash from snapshots where k = 'with-copy'),
  'history untouched by deleting a saved program');

-- ---------------------------------------------------------------------------
-- Template reorders (own split)
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.reorder_template_days('cccccccc-0000-0000-0000-0000000000a1',
    array['dddddddd-0000-0000-0000-0000000000a3', 'dddddddd-0000-0000-0000-0000000000a1', 'dddddddd-0000-0000-0000-0000000000a2']::uuid[])$$,
  'reorder_template_days works on an own split'
);
select is(
  (select array_agg(name order by position) from public.template_days where template_id = 'cccccccc-0000-0000-0000-0000000000a1'),
  array['Arms', 'Upper', 'Lower'],
  'split days follow the new order'
);
select lives_ok(
  $$select public.reorder_template_exercises('dddddddd-0000-0000-0000-0000000000a1',
    array['dddddddd-2222-0000-0000-000000000002', 'dddddddd-2222-0000-0000-000000000001']::uuid[])$$,
  'reorder_template_exercises works on an own split'
);
select is(
  (select array_agg(id order by position) from public.template_exercises where template_day_id = 'dddddddd-0000-0000-0000-0000000000a1'),
  array['dddddddd-2222-0000-0000-000000000002', 'dddddddd-2222-0000-0000-000000000001']::uuid[],
  'split exercises follow the new order'
);
select throws_ok(
  $$select public.reorder_template_days('cccccccc-0000-0000-0000-000000000001',
    array['dddddddd-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001']::uuid[])$$,
  'P0002', null, 'premade split days cannot be reordered'
);
select throws_ok(
  $$select public.reorder_template_exercises('dddddddd-0000-0000-0000-000000000001',
    array['dddddddd-1111-0000-0000-000000000002', 'dddddddd-1111-0000-0000-000000000001', 'dddddddd-1111-0000-0000-000000000003']::uuid[])$$,
  'P0002', null, 'premade split exercises cannot be reordered'
);

-- A program started from the custom split follows its order.
insert into ids values ('p2', public.start_program('cccccccc-0000-0000-0000-0000000000a1', 'sequence', 6, '2027-01-04'));
select is(
  (select array_agg(name order by position) from public.program_days where program_id = (select v from ids where k = 'p2')),
  array['Arms', 'Upper', 'Lower'],
  'starting a custom split copies its day order'
);
select is(
  (select status::text from public.programs where id = (select v from ids where k = 'p1')),
  'completed',
  'starting another program completes the previous one'
);

-- ===========================================================================
-- As user B: nothing of A's can be touched
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select throws_ok(
  format('select public.reorder_program_days(%L, array[%L, %L]::uuid[])',
    (select v from ids where k = 'p1'), (select v from ids where k = 'p1d0'), (select v from ids where k = 'p1d1')),
  'P0002', null, 'B cannot reorder A''s program days'
);
select throws_ok(
  format('select public.reorder_program_exercises(%L, %L::uuid[])',
    (select v from ids where k = 'p1d0'), '{}'),
  'P0002', null, 'B cannot reorder A''s program exercises'
);
select throws_ok(
  format('select public.set_program_schedule(%L, ''sequence'', array[1, 2])', (select v from ids where k = 'p1')),
  'P0002', null, 'B cannot change A''s schedule'
);
select throws_ok(
  $$select public.reorder_template_days('cccccccc-0000-0000-0000-0000000000a1',
    array['dddddddd-0000-0000-0000-0000000000a1', 'dddddddd-0000-0000-0000-0000000000a2', 'dddddddd-0000-0000-0000-0000000000a3']::uuid[])$$,
  'P0002', null, 'B cannot reorder A''s split'
);
delete from public.programs where id = (select v from ids where k = 'p1');

reset role;
select is(
  (select count(*)::int from public.programs where id = (select v from ids where k = 'p1')),
  1,
  'B cannot delete A''s program'
);

select * from finish();
rollback;
