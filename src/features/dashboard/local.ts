import type { LastSession } from '@/features/dashboard/api';
import type { LoggedWorkout } from '@/features/dashboard/today';
import { toIsoDate } from '@/features/programs/schedule';
import type { LocalWorkout } from '@/features/workout/schemas';
import { completedSets } from '@/features/workout/session';

/**
 * Completed workouts on this device that the server may not have yet, merged
 * into what the dashboard reads, so it's right offline and before a sync.
 */

function toLogged(workout: LocalWorkout): LoggedWorkout {
  return {
    programDayId: workout.programDayId,
    programWeek: workout.programWeek,
    date: toIsoDate(new Date(workout.startedAt)),
  };
}

function programWorkouts(local: readonly LocalWorkout[], programId: string) {
  return local.filter((workout) => workout.status === 'completed' && workout.programId === programId);
}

/** This week's workouts: the server's plus the local ones of the same week. */
export function mergeWeekWorkouts(
  server: readonly LoggedWorkout[],
  local: readonly LocalWorkout[],
  programId: string,
  week: number
): LoggedWorkout[] {
  const extra = programWorkouts(local, programId)
    .filter((workout) => workout.programWeek === week)
    .map(toLogged);
  return [...server, ...extra];
}

/** The most recent completed workout of the program, from either source. */
export function mergeLastProgramWorkout(
  server: LoggedWorkout | null,
  local: readonly LocalWorkout[],
  programId: string
): LoggedWorkout | null {
  const newest = programWorkouts(local, programId)
    .slice().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .at(0);
  if (!newest) return server;
  const logged = toLogged(newest);
  // The server only gives a date; a local workout on the same day is the newer one.
  return !server || logged.date >= server.date ? logged : server;
}

function toLastSession(workout: LocalWorkout): LastSession {
  return {
    id: workout.id,
    dayName: workout.dayName,
    startedAt: workout.startedAt,
    endedAt: workout.endedAt,
    setCount: workout.exercises
      .filter((exercise) => exercise.status === 'done')
      .reduce((count, exercise) => count + completedSets(exercise).length, 0),
  };
}

/** The newest completed workout from any program, from either source. */
export function mergeLastSession(
  server: LastSession | null,
  local: readonly LocalWorkout[]
): LastSession | null {
  const newest = local
    .filter((workout) => workout.status === 'completed')
    .slice().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .at(0);
  if (!newest) return server;
  if (!server || Date.parse(newest.startedAt) >= Date.parse(server.startedAt)) {
    return toLastSession(newest);
  }
  return server;
}
