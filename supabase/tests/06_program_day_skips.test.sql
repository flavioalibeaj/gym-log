-- Phase 5 database tests: program_day_skips (RLS, grants, uniqueness, cascade).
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
  ('bbbbbbbb-0000-0000-0000-0000000000b1', '22222222-2222-2222-2222-222222222222', 'B Program', 'active', 'fixed_weekdays', 8, '2026-12-07');

insert into public.program_days (id, program_id, position, name, weekday) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000a1', 0, 'Push A', 1),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000a1', 1, 'Pull A', 2),
  ('bbbbbbbb-1111-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-0000000000b1', 0, 'B Day', 1);

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------
select has_table('public', 'program_day_skips', 'program_day_skips exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.program_day_skips'::regclass),
  'RLS is enabled on program_day_skips'
);
select table_privs_are('public', 'program_day_skips', 'authenticated', array['SELECT', 'INSERT', 'DELETE'],
  'authenticated can read, add and remove skips');
select table_privs_are('public', 'program_day_skips', 'anon', array[]::text[],
  'anon has no privileges on program_day_skips');

-- ===========================================================================
-- As user A
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.program_day_skips (program_day_id, program_week)
    values ('aaaaaaaa-1111-0000-0000-000000000002', 1)$$,
  'A skips their own day'
);
select throws_ok(
  $$insert into public.program_day_skips (program_day_id, program_week)
    values ('aaaaaaaa-1111-0000-0000-000000000002', 1)$$,
  '23505', null, 'the same day cannot be skipped twice in one week'
);
select lives_ok(
  $$insert into public.program_day_skips (program_day_id, program_week)
    values ('aaaaaaaa-1111-0000-0000-000000000002', 2)$$,
  'the same day can be skipped in another week'
);
select throws_ok(
  $$insert into public.program_day_skips (program_day_id, program_week)
    values ('aaaaaaaa-1111-0000-0000-000000000001', 0)$$,
  '23514', null, 'program_week must be at least 1'
);
select throws_ok(
  $$insert into public.program_day_skips (program_day_id, program_week)
    values ('bbbbbbbb-1111-0000-0000-000000000001', 1)$$,
  '42501', null, 'A cannot skip B''s day'
);
select throws_ok(
  $$update public.program_day_skips set program_week = 3$$,
  '42501', null, 'skips cannot be updated'
);
select is((select count(*)::int from public.program_day_skips), 2, 'A sees their own skips');

-- ===========================================================================
-- As user B
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.program_day_skips), 0, 'B cannot see A''s skips');
delete from public.program_day_skips;

reset role;
select is((select count(*)::int from public.program_day_skips), 2, 'B cannot delete A''s skips');

-- ===========================================================================
-- Cascade: removing the day removes its skips
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

delete from public.program_day_skips where program_week = 2;
select is((select count(*)::int from public.program_day_skips), 1, 'A removes their own skip');

delete from public.program_days where id = 'aaaaaaaa-1111-0000-0000-000000000002';

reset role;
select is((select count(*)::int from public.program_day_skips), 0, 'deleting the day removes its skips');

select * from finish();
rollback;
