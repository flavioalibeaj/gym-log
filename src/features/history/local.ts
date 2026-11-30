import type {
  ExerciseSession,
  HistoryExercise,
  HistorySet,
  ProgramHistoryEntry,
  WorkoutDetail,
  WorkoutListEntry,
} from '@/features/history/api';
import type { LocalExercise, LocalWorkout } from '@/features/workout/schemas';
import { completedSets, isExerciseDone } from '@/features/workout/session';

/**
 * Completed workouts on this device that the server may not have yet, shown
 * in history right away (like the dashboard, `src/features/dashboard/local.ts`).
 * They're converted the way `sync_workout` stores them: only completed sets,
 * and an exercise without one counts as skipped.
 */

function completed(local: readonly LocalWorkout[]) {
  return local.filter((workout) => workout.status === 'completed');
}

function toHistorySets(exercise: LocalExercise): HistorySet[] {
  return completedSets(exercise).map((set, i) => ({
    id: set.id,
    setNumber: i + 1,
    weightKg: set.weightKg,
    reps: set.reps,
    durationSeconds: set.durationSeconds,
    distanceM: set.distanceM,
    rir: set.rir,
    setType: set.setType,
    note: set.note,
    failedLastRep: set.failedLastRep && (set.reps ?? 0) >= 1,
    repsUncertain: set.repsUncertain,
  }));
}

function toHistoryExercise(exercise: LocalExercise): HistoryExercise {
  const done = isExerciseDone(exercise);
  return {
    id: exercise.id,
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    trackingType: exercise.trackingType,
    status: done ? 'done' : 'skipped',
    swappedFromExerciseId: exercise.swappedFromExerciseId,
    swappedFromName: null,
    plannedSets: exercise.plannedSets,
    repMin: exercise.repMin,
    repMax: exercise.repMax,
    sets: done ? toHistorySets(exercise) : [],
  };
}

export function toWorkoutDetail(workout: LocalWorkout, programName: string | null): WorkoutDetail {
  const exercises = workout.exercises
    .slice()
    .sort((a, b) => a.position - b.position)
    .map(toHistoryExercise);
  const done = exercises.filter((exercise) => exercise.status === 'done');
  return {
    id: workout.id,
    programId: workout.programId,
    programName,
    dayName: workout.dayName,
    programWeek: workout.programWeek,
    startedAt: workout.startedAt,
    endedAt: workout.endedAt,
    setCount: done.reduce((count, exercise) => count + exercise.sets.length, 0),
    exerciseCount: done.length,
    skippedCount: exercises.length - done.length,
    exercises,
  };
}

const newestFirst = (a: { startedAt: string }, b: { startedAt: string }) =>
  // Server times end in "+00:00", device times in "Z", so compare instants.
  Date.parse(b.startedAt) - Date.parse(a.startedAt);

/** The workout list: server pages plus local workouts matching the filter, newest first. */
export function mergeWorkoutList(
  server: readonly WorkoutListEntry[],
  local: readonly LocalWorkout[],
  programId: string | null,
  programNames: ReadonlyMap<string, string>
): WorkoutListEntry[] {
  const known = new Set(server.map((entry) => entry.id));
  const extra = completed(local)
    .filter((workout) => !known.has(workout.id))
    .filter((workout) => !programId || workout.programId === programId)
    .map((workout) => {
      const { exercises: _exercises, ...entry } = toWorkoutDetail(
        workout,
        workout.programId ? (programNames.get(workout.programId) ?? null) : null
      );
      return entry;
    });
  return [...server, ...extra].sort(newestFirst);
}

/** Program workout counts, plus completed workouts that haven't synced yet. */
export function mergeProgramCounts(
  server: readonly ProgramHistoryEntry[],
  pending: readonly LocalWorkout[]
): ProgramHistoryEntry[] {
  return server.map((program) => ({
    ...program,
    workoutCount:
      program.workoutCount + pending.filter((workout) => workout.programId === program.id).length,
  }));
}

/** Sessions of one exercise, from the server and the device, newest first. */
export function mergeExerciseSessions(
  server: readonly ExerciseSession[],
  local: readonly LocalWorkout[],
  exerciseId: string
): ExerciseSession[] {
  const known = new Set(server.map((session) => session.id));
  const extra: ExerciseSession[] = [];
  for (const workout of completed(local)) {
    for (const exercise of workout.exercises) {
      if (exercise.exerciseId !== exerciseId || known.has(exercise.id)) continue;
      if (!isExerciseDone(exercise)) continue;
      extra.push({
        id: exercise.id,
        workoutId: workout.id,
        startedAt: workout.startedAt,
        dayName: workout.dayName,
        sets: toHistorySets(exercise),
      });
    }
  }
  return [...server, ...extra].sort(newestFirst);
}
