import type { PlanDay, Program } from '@/features/programs/api';
import { addDays, daysBetween, parseIsoDate } from '@/features/programs/schedule';

/**
 * Dashboard rules (SPEC 3.7). Pure functions, so both schedule modes can be
 * tested without a clock or a database.
 *
 * Program week: week 1 is the 7 days from start_date, week 2 the next 7, and
 * so on. Each weekday occurs exactly once in a week, so "earlier this week"
 * means earlier in the current program week.
 */

/** A completed workout of the active program. */
export type LoggedWorkout = {
  programDayId: string | null;
  programWeek: number | null;
  /** Local calendar date (YYYY-MM-DD) the workout started. */
  date: string;
};

export type MissedDay = { day: PlanDay; date: string };

export type TodayWorkout =
  /** The day to do today. `done` once a completed workout exists for it. */
  | { kind: 'workout'; day: PlanDay; done: boolean; doneTodayName: string | null }
  | { kind: 'rest' }
  /** The program has no days, or (fixed weekdays) none has a weekday. */
  | { kind: 'no_days' };

export type DashboardPlan =
  | { kind: 'not_started'; startDate: string; week: 0; totalWeeks: number; firstDay: PlanDay | null }
  | { kind: 'ended'; week: number; totalWeeks: number }
  | {
      kind: 'active';
      week: number;
      totalWeeks: number;
      today: TodayWorkout;
      /** Fixed weekdays only: scheduled earlier this week, not done or skipped. */
      missed: MissedDay[];
    };

/** 0 before the start date, then 1, 2, … */
export function programWeek(startDate: string, today: string) {
  const days = daysBetween(startDate, today);
  return days < 0 ? 0 : Math.floor(days / 7) + 1;
}

/** The first date of a program week. */
export function weekStartDate(startDate: string, week: number) {
  return addDays(startDate, 7 * (week - 1));
}

/** The date a weekday falls on within the program week that starts on `weekStart`. */
export function dateInWeek(weekStart: string, weekday: number) {
  const offset = (weekday - parseIsoDate(weekStart).getDay() + 7) % 7;
  return addDays(weekStart, offset);
}

type PlanInput = {
  program: Pick<Program, 'schedule_mode' | 'start_date' | 'total_weeks' | 'days'>;
  today: string;
  /** Fixed weekdays: completed workouts of this program in the current week. */
  weekWorkouts: LoggedWorkout[];
  /** Sequence: the most recent completed workout of this program. */
  lastWorkout: LoggedWorkout | null;
  /** Fixed weekdays: days skipped in the current week. */
  skippedDayIds: readonly string[];
};

export function dashboardPlan(input: PlanInput): DashboardPlan {
  const { program, today } = input;
  // start_program and activate_program always set it; fall back to today.
  const startDate = program.start_date ?? today;
  const week = programWeek(startDate, today);
  const totalWeeks = program.total_weeks;

  if (week === 0) {
    return { kind: 'not_started', startDate, week: 0, totalWeeks, firstDay: firstDay(input, startDate) };
  }
  if (week > totalWeeks) {
    return { kind: 'ended', week, totalWeeks };
  }

  if (program.schedule_mode === 'sequence') {
    return { kind: 'active', week, totalWeeks, today: nextInSequence(input), missed: [] };
  }
  return { kind: 'active', week, totalWeeks, ...fixedWeekdays(input, startDate, week) };
}

function fixedWeekdays(input: PlanInput, startDate: string, week: number) {
  const { program, today, weekWorkouts, skippedDayIds } = input;
  const weekStart = weekStartDate(startDate, week);
  const doneIds = new Set(
    weekWorkouts
      .filter((workout) => workout.programWeek === week)
      .map((workout) => workout.programDayId)
  );
  const skipped = new Set(skippedDayIds);

  const scheduled = program.days
    .filter((day): day is PlanDay & { weekday: number } => day.weekday !== null)
    .map((day) => ({ day, date: dateInWeek(weekStart, day.weekday) }));

  const missed = scheduled
    .filter(({ day, date }) => date < today && !doneIds.has(day.id) && !skipped.has(day.id))
    .sort((a, b) => a.date.localeCompare(b.date));

  const todays = scheduled.find(({ date }) => date === today);
  let todayWorkout: TodayWorkout;
  if (scheduled.length === 0) {
    todayWorkout = { kind: 'no_days' };
  } else if (todays) {
    todayWorkout = { kind: 'workout', day: todays.day, done: doneIds.has(todays.day.id), doneTodayName: null };
  } else {
    todayWorkout = { kind: 'rest' };
  }

  return { today: todayWorkout, missed };
}

/** The day after the last completed one (by position, wrapping), or the first day. */
function nextInSequence({ program, lastWorkout, today }: PlanInput): TodayWorkout {
  const days = program.days;
  if (days.length === 0) return { kind: 'no_days' };

  const lastIndex = lastWorkout ? days.findIndex((day) => day.id === lastWorkout.programDayId) : -1;
  const next = lastIndex === -1 ? days[0] : days[(lastIndex + 1) % days.length];
  const doneToday =
    lastIndex !== -1 && lastWorkout?.date === today ? days[lastIndex].name : null;

  return { kind: 'workout', day: next, done: false, doneTodayName: doneToday };
}

/** The first workout of a program that hasn't started yet. */
function firstDay({ program }: PlanInput, startDate: string): PlanDay | null {
  if (program.schedule_mode === 'sequence') return program.days[0] ?? null;
  const dated = program.days
    .filter((day): day is PlanDay & { weekday: number } => day.weekday !== null)
    .map((day) => ({ day, date: dateInWeek(startDate, day.weekday) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return dated[0]?.day ?? null;
}
