import { durationLabel, sessionDateLabel } from '@/features/dashboard/format';
import {
  dashboardPlan,
  dateInWeek,
  programWeek,
  type DashboardPlan,
  type LoggedWorkout,
} from '@/features/dashboard/today';
import type { PlanDay, Program } from '@/features/programs/api';
import { daysBetween, setsForWeek } from '@/features/programs/schedule';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: {} }));

// Mon 7 Dec 2026. Push A is on Mondays, Pull A on Tuesdays, Legs A on Thursdays.
const MON = '2026-12-07';

function day(id: string, name: string, weekday: number | null, position: number): PlanDay {
  return { id, name, weekday, position, exercises: [] };
}

const DAYS = [day('push', 'Push A', 1, 0), day('pull', 'Pull A', 2, 1), day('legs', 'Legs A', 4, 2)];

type ProgramInput = Pick<Program, 'schedule_mode' | 'start_date' | 'total_weeks' | 'days'>;

function program(overrides: Partial<ProgramInput> = {}): ProgramInput {
  return { schedule_mode: 'fixed_weekdays', start_date: MON, total_weeks: 8, days: DAYS, ...overrides };
}

function done(programDayId: string, programWeek: number, date: string): LoggedWorkout {
  return { programDayId, programWeek, date };
}

function plan(
  today: string,
  {
    weekWorkouts = [],
    lastWorkout = null,
    skippedDayIds = [],
    ...overrides
  }: Partial<ProgramInput> & {
    weekWorkouts?: LoggedWorkout[];
    lastWorkout?: LoggedWorkout | null;
    skippedDayIds?: string[];
  } = {}
) {
  return dashboardPlan({ program: program(overrides), today, weekWorkouts, lastWorkout, skippedDayIds });
}

function active(result: DashboardPlan) {
  if (result.kind !== 'active') throw new Error(`Expected an active plan, got ${result.kind}`);
  return result;
}

describe('programWeek', () => {
  it('counts 7-day weeks from the start date', () => {
    expect(programWeek(MON, '2026-12-06')).toBe(0);
    expect(programWeek(MON, MON)).toBe(1);
    expect(programWeek(MON, '2026-12-13')).toBe(1);
    expect(programWeek(MON, '2026-12-14')).toBe(2);
    expect(programWeek(MON, '2027-01-31')).toBe(8);
  });

  it('is not thrown off by daylight saving time', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-10-30', '2027-11-01')).toBe(2);
  });
});

describe('dateInWeek', () => {
  it('finds the weekday inside a week that starts mid-week', () => {
    // Week starting Thursday 10 Dec: Monday is the 14th, Thursday the 10th.
    expect(dateInWeek('2026-12-10', 1)).toBe('2026-12-14');
    expect(dateInWeek('2026-12-10', 4)).toBe('2026-12-10');
  });
});

describe('dashboardPlan: fixed weekdays', () => {
  it("shows today's workout", () => {
    const result = active(plan(MON));
    expect(result.week).toBe(1);
    expect(result.today).toMatchObject({ kind: 'workout', done: false });
    expect(result.today.kind === 'workout' && result.today.day.id).toBe('push');
    expect(result.missed).toEqual([]);
  });

  it('shows a rest day when nothing is scheduled', () => {
    expect(active(plan('2026-12-09')).today).toEqual({ kind: 'rest' });
  });

  it('marks today done once it was logged this week', () => {
    const result = active(plan(MON, { weekWorkouts: [done('push', 1, MON)] }));
    expect(result.today).toMatchObject({ kind: 'workout', done: true });
  });

  it('lists missed days from earlier this week, oldest first', () => {
    const result = active(plan('2026-12-11')); // Friday
    expect(result.missed.map((m) => [m.day.id, m.date])).toEqual([
      ['push', '2026-12-07'],
      ['pull', '2026-12-08'],
      ['legs', '2026-12-10'],
    ]);
  });

  it('leaves out days that were done or skipped', () => {
    const result = active(
      plan('2026-12-11', { weekWorkouts: [done('push', 1, '2026-12-07')], skippedDayIds: ['legs'] })
    );
    expect(result.missed.map((m) => m.day.id)).toEqual(['pull']);
  });

  it('a missed day done later in the week is no longer missed', () => {
    const result = active(plan('2026-12-09', { weekWorkouts: [done('push', 1, '2026-12-09')] }));
    expect(result.missed.map((m) => m.day.id)).toEqual(['pull']);
  });

  it('ignores workouts from another week', () => {
    // Week 2 starts Monday 14 Dec. Last week's Push A doesn't count.
    const result = active(plan('2026-12-15', { weekWorkouts: [done('push', 1, '2026-12-07')] }));
    expect(result.week).toBe(2);
    expect(result.missed.map((m) => m.day.id)).toEqual(['push']);
  });

  it('starts a new week with nothing missed', () => {
    expect(active(plan('2026-12-14')).missed).toEqual([]);
  });

  it('never counts days before a mid-week start as missed', () => {
    // Started Thursday 10 Dec. On Monday 14 Dec it's still week 1.
    const result = active(plan('2026-12-14', { start_date: '2026-12-10' }));
    expect(result.week).toBe(1);
    expect(result.today.kind === 'workout' && result.today.day.id).toBe('push');
    expect(result.missed.map((m) => [m.day.id, m.date])).toEqual([['legs', '2026-12-10']]);
  });

  it('reports a program with no weekdays', () => {
    const days = DAYS.map((d) => ({ ...d, weekday: null }));
    expect(active(plan(MON, { days })).today).toEqual({ kind: 'no_days' });
  });
});

describe('dashboardPlan: next in sequence', () => {
  const sequence = { schedule_mode: 'sequence' as const };

  function next(result: DashboardPlan) {
    const today = active(result).today;
    return today.kind === 'workout' ? today.day.id : today.kind;
  }

  it('starts with the first day', () => {
    expect(next(plan(MON, sequence))).toBe('push');
  });

  it('continues after the last completed day', () => {
    expect(next(plan(MON, { ...sequence, lastWorkout: done('push', 1, '2026-12-05') }))).toBe('pull');
  });

  it('wraps around after the last day', () => {
    expect(next(plan(MON, { ...sequence, lastWorkout: done('legs', 1, '2026-12-05') }))).toBe('push');
  });

  it('starts over when the last day was deleted', () => {
    expect(next(plan(MON, { ...sequence, lastWorkout: done('gone', 1, '2026-12-05') }))).toBe('push');
  });

  it("mentions a workout already done today", () => {
    const result = active(plan(MON, { ...sequence, lastWorkout: done('push', 1, MON) }));
    expect(result.today).toMatchObject({ kind: 'workout', doneTodayName: 'Push A' });
  });

  it('never reports missed days', () => {
    expect(active(plan('2026-12-11', sequence)).missed).toEqual([]);
  });

  it('reports a program with no days', () => {
    expect(active(plan(MON, { ...sequence, days: [] })).today).toEqual({ kind: 'no_days' });
  });
});

describe('dashboardPlan: before and after the program', () => {
  it("hasn't started yet: shows the first scheduled day", () => {
    // Starts Tuesday 8 Dec, so Pull A (Tuesday) comes before Push A (Monday 14th).
    const result = plan(MON, { start_date: '2026-12-08' });
    expect(result).toMatchObject({ kind: 'not_started', startDate: '2026-12-08', totalWeeks: 8 });
    expect(result.kind === 'not_started' && result.firstDay?.id).toBe('pull');
  });

  it("hasn't started yet in sequence mode: shows the first day", () => {
    const result = plan(MON, { start_date: '2026-12-10', schedule_mode: 'sequence' });
    expect(result.kind === 'not_started' && result.firstDay?.id).toBe('push');
  });

  it('is still running in the last week', () => {
    expect(plan('2027-01-31').kind).toBe('active');
  });

  it('ends after the last week, in both modes', () => {
    expect(plan('2027-02-01')).toMatchObject({ kind: 'ended', week: 9, totalWeeks: 8 });
    expect(plan('2027-02-01', { schedule_mode: 'sequence' }).kind).toBe('ended');
  });
});

describe('setsForWeek', () => {
  const slot = {
    sets: 3,
    setProgression: [
      { from_week: 2, sets: 3 },
      { from_week: 4, sets: 4 },
    ],
  };

  it('follows the set progression', () => {
    expect(setsForWeek(slot, 1)).toBe(3);
    expect(setsForWeek(slot, 3)).toBe(3);
    expect(setsForWeek(slot, 4)).toBe(4);
    expect(setsForWeek(slot, 12)).toBe(4);
  });

  it('uses the exercise sets without a progression', () => {
    expect(setsForWeek({ sets: 5, setProgression: null }, 6)).toBe(5);
  });
});

describe('last session labels', () => {
  it('formats the duration', () => {
    expect(durationLabel('2026-12-06T17:00:00Z', '2026-12-06T17:48:00Z')).toBe('48 min');
    expect(durationLabel('2026-12-06T17:00:00Z', '2026-12-06T18:05:00Z')).toBe('1 h 05 min');
    expect(durationLabel('2026-12-06T17:00:00Z', null)).toBeNull();
  });

  it('uses Today and Yesterday', () => {
    expect(sessionDateLabel('2026-12-07T09:00:00', MON)).toBe('Today');
    expect(sessionDateLabel('2026-12-06T09:00:00', MON)).toBe('Yesterday');
    expect(sessionDateLabel('2026-12-01T09:00:00', MON)).toBe('Tue, 1 Dec 2026');
  });
});
