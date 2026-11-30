import { mergeLastProgramWorkout, mergeWeekWorkouts } from '@/features/dashboard/local';
import { useLastProgramWorkout, useSkips, useWeekWorkouts } from '@/features/dashboard/queries';
import { dashboardPlan, programWeek, type DashboardPlan } from '@/features/dashboard/today';
import type { Program } from '@/features/programs/api';
import { useLocalCompletedWorkouts } from '@/features/workout/store';

type TodayPlanResult =
  | { status: 'pending' }
  | { status: 'error'; retry: () => void }
  | { status: 'success'; plan: DashboardPlan };

/**
 * Combines the active program with this week's workouts and skips (fixed
 * weekdays) or the last workout (sequence) into what to show today.
 * Completed workouts still on this device count too.
 */
export function useTodayPlan(program: Program, today: string): TodayPlanResult {
  const week = programWeek(program.start_date ?? today, today);
  const running = week >= 1 && week <= program.total_weeks;
  const fixed = program.schedule_mode === 'fixed_weekdays';

  const weekWorkouts = useWeekWorkouts(program.id, week, running && fixed);
  const skips = useSkips(program.id, week, running && fixed);
  const lastWorkout = useLastProgramWorkout(program.id, running && !fixed);
  const local = useLocalCompletedWorkouts();

  const modeQueries = fixed ? [weekWorkouts, skips] : [lastWorkout];
  const needed = running ? modeQueries : [];
  if (needed.some((query) => query.isError)) {
    return {
      status: 'error',
      retry: () => needed.forEach((query) => void query.refetch()),
    };
  }
  if (needed.some((query) => query.isPending)) return { status: 'pending' };

  return {
    status: 'success',
    plan: dashboardPlan({
      program,
      today,
      weekWorkouts: mergeWeekWorkouts(weekWorkouts.data ?? [], local, program.id, week),
      skippedDayIds: skips.data ?? [],
      lastWorkout: mergeLastProgramWorkout(lastWorkout.data ?? null, local, program.id),
    }),
  };
}
