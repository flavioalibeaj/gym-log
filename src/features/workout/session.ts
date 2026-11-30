import type { Exercise } from '@/features/exercises/api';
import type { PlanDay } from '@/features/programs/api';
import { setsForWeek } from '@/features/programs/schedule';
import type { SetValues } from '@/features/workout/format';
import type { LocalExercise, LocalSet, LocalWorkout } from '@/features/workout/schemas';
import type { Json } from '@/types/database.types';

/**
 * The active workout's rules (SPEC 3.8) as pure functions over the local
 * workout document. The store persists whatever these return.
 */

/** A set from the most recent completed session of an exercise in the program. */
export type LastSet = SetValues & { setNumber: number };
export type LastTime = { workoutId: string; startedAt: string; sets: LastSet[] };
/** By exercise id. */
export type LastTimeMap = Record<string, LastTime>;

export type ExerciseInfo = Pick<Exercise, 'id' | 'name' | 'tracking_type' | 'muscle_group_id'>;

type NewId = () => string;

function emptySet(id: string, setNumber: number): LocalSet {
  return {
    id,
    setNumber,
    weightKg: null,
    reps: null,
    durationSeconds: null,
    distanceM: null,
    rir: null,
    setType: null,
    note: null,
    failedLastRep: false,
    repsUncertain: false,
    completedAt: null,
  };
}

/** Rows pre-filled with last time's values. The rep markers are not copied (SPEC 3.8). */
function prefilledSets(count: number, last: LastTime | undefined, newId: NewId): LocalSet[] {
  return Array.from({ length: count }, (_, i) => {
    const source = last?.sets[i] ?? last?.sets.at(-1);
    const set = emptySet(newId(), i + 1);
    if (!source) return set;
    return {
      ...set,
      weightKg: source.weightKg,
      reps: source.reps,
      durationSeconds: source.durationSeconds,
      distanceM: source.distanceM,
    };
  });
}

type CreateWorkoutInput = {
  id: string;
  userId: string;
  programId: string;
  day: PlanDay;
  week: number;
  /** The exercise library, for each exercise's tracking type. */
  exercises: readonly ExerciseInfo[];
  lastTime: LastTimeMap;
  now: string;
  newId: NewId;
};

/** A copy of the day's planned exercises for this week (SPEC 3.8 "Start workout"). */
export function createWorkout(input: CreateWorkoutInput): LocalWorkout {
  const { day, week, newId } = input;
  const library = new Map(input.exercises.map((exercise) => [exercise.id, exercise]));

  return {
    id: input.id,
    userId: input.userId,
    programId: input.programId,
    programDayId: day.id,
    dayName: day.name,
    programWeek: week,
    status: 'in_progress',
    startedAt: input.now,
    endedAt: null,
    rest: null,
    exercises: day.exercises.map((slot, position) => {
      const plannedSets = setsForWeek(slot, week);
      return {
        id: newId(),
        exerciseId: slot.exerciseId,
        exerciseName: slot.exerciseName,
        trackingType: library.get(slot.exerciseId)?.tracking_type ?? 'weight_reps',
        muscleGroupId: slot.muscleGroupId,
        programExerciseId: slot.id,
        position,
        status: 'done',
        swappedFromExerciseId: null,
        plannedSets,
        repMin: slot.repMin,
        repMax: slot.repMax,
        restSeconds: slot.restSeconds,
        sets: prefilledSets(plannedSets, input.lastTime[slot.exerciseId], newId),
      };
    }),
  };
}

function mapExercise(
  workout: LocalWorkout,
  exerciseId: string,
  update: (exercise: LocalExercise) => LocalExercise
): LocalWorkout {
  return {
    ...workout,
    exercises: workout.exercises.map((exercise) =>
      exercise.id === exerciseId ? update(exercise) : exercise
    ),
  };
}

export type SetPatch = Partial<Omit<LocalSet, 'id' | 'setNumber' | 'completedAt'>>;

/** Changes a set's values. "f" needs at least one rep (database check). */
/**
 * Sets are done in order: a ticked set, or the first one not ticked yet. The
 * rows after it can't be changed or ticked until the sets before are done.
 */
export function isSetOpen(exercise: LocalExercise, setId: string): boolean {
  const set = exercise.sets.find((item) => item.id === setId);
  if (!set) return false;
  if (set.completedAt !== null) return true;
  return exercise.sets.find((item) => item.completedAt === null)?.id === setId;
}

export function updateSet(workout: LocalWorkout, exerciseId: string, setId: string, patch: SetPatch) {
  const exercise = workout.exercises.find((item) => item.id === exerciseId);
  if (!exercise || !isSetOpen(exercise, setId)) return workout;
  return mapExercise(workout, exerciseId, (item) => ({
    ...item,
    sets: item.sets.map((set) => {
      if (set.id !== setId) return set;
      const next = { ...set, ...patch };
      if (next.reps === null || next.reps < 1) next.failedLastRep = false;
      return next;
    }),
  }));
}

export type SetField = 'weight' | 'reps' | 'duration' | 'distance';

/**
 * The fields a set needs before it can be ticked, by tracking type (SPEC 3.1).
 * A bodyweight set's added weight is optional. Zero counts as entered.
 */
export function missingSetFields(set: LocalSet, trackingType: LocalExercise['trackingType']): SetField[] {
  const required: Record<LocalExercise['trackingType'], SetField[]> = {
    weight_reps: ['weight', 'reps'],
    bodyweight_reps: ['reps'],
    assisted_reps: ['weight', 'reps'],
    time: ['duration'],
    distance_time: ['distance', 'duration'],
  };
  const values: Record<SetField, number | null> = {
    weight: set.weightKg,
    reps: set.reps,
    duration: set.durationSeconds,
    distance: set.distanceM,
  };
  return required[trackingType].filter((field) => values[field] === null);
}

/**
 * A ticked set can be un-ticked only while the rest it started is running.
 * Once that rest is over, skipped or replaced by another tick, the set is
 * locked (its values stay editable). No rest time means no undo.
 */
export function canUntickSet(workout: LocalWorkout, setId: string, now: string): boolean {
  const rest = workout.rest;
  return !!rest && rest.setId === setId && Date.parse(rest.endsAt) > Date.parse(now);
}

/**
 * Ticks a set off (or un-ticks it, see canUntickSet). Completing a set starts
 * the rest timer with the exercise's rest time.
 */
export function toggleSetComplete(
  workout: LocalWorkout,
  exerciseId: string,
  setId: string,
  now: string
): LocalWorkout {
  const exercise = workout.exercises.find((item) => item.id === exerciseId);
  const set = exercise?.sets.find((item) => item.id === setId);
  if (!exercise || !set) return workout;

  const completing = set.completedAt === null;
  if (completing ? !isSetOpen(exercise, setId) : !canUntickSet(workout, setId, now)) return workout;
  const next = mapExercise(workout, exerciseId, (item) => ({
    ...item,
    // Logging a set un-skips the exercise.
    status: completing ? 'done' : item.status,
    sets: item.sets.map((row) => (row.id === setId ? { ...row, completedAt: completing ? now : null } : row)),
  }));

  // Un-ticking during the set's own rest: there's nothing to rest from.
  if (!completing) return { ...next, rest: null };
  if (exercise.restSeconds <= 0) return next;
  return {
    ...next,
    rest: {
      endsAt: new Date(Date.parse(now) + exercise.restSeconds * 1000).toISOString(),
      totalSeconds: exercise.restSeconds,
      notificationId: null,
      setId,
    },
  };
}

/** Adds a row with the previous row's values (not completed, no markers). */
export function addSet(workout: LocalWorkout, exerciseId: string, newId: NewId) {
  return mapExercise(workout, exerciseId, (exercise) => {
    const previous = exercise.sets.at(-1);
    const set = emptySet(newId(), exercise.sets.length + 1);
    return {
      ...exercise,
      sets: [
        ...exercise.sets,
        previous
          ? {
              ...set,
              weightKg: previous.weightKg,
              reps: previous.reps,
              durationSeconds: previous.durationSeconds,
              distanceM: previous.distanceM,
            }
          : set,
      ],
    };
  });
}

/** Removes the last row. */
export function removeLastSet(workout: LocalWorkout, exerciseId: string) {
  return mapExercise(workout, exerciseId, (exercise) => ({
    ...exercise,
    sets: exercise.sets.slice(0, -1),
  }));
}

export function setExerciseSkipped(workout: LocalWorkout, exerciseId: string, skipped: boolean) {
  return mapExercise(workout, exerciseId, (exercise) => ({
    ...exercise,
    status: skipped ? 'skipped' : 'done',
  }));
}

/**
 * Replaces an exercise for this workout. Sets, rep range and rest stay; the
 * rows are pre-filled from the new exercise's last time, and any logged sets
 * of the old exercise are dropped (the caller confirms that first).
 */
export function swapExercise(
  workout: LocalWorkout,
  exerciseId: string,
  replacement: ExerciseInfo,
  last: LastTime | undefined,
  newId: NewId
) {
  return mapExercise(workout, exerciseId, (exercise) => {
    const original = exercise.swappedFromExerciseId ?? exercise.exerciseId;
    return {
      ...exercise,
      exerciseId: replacement.id,
      exerciseName: replacement.name,
      trackingType: replacement.tracking_type,
      muscleGroupId: replacement.muscle_group_id,
      status: 'done',
      // Swapping back to the planned exercise is no swap at all.
      swappedFromExerciseId: original === replacement.id ? null : original,
      sets: prefilledSets(Math.max(exercise.sets.length, 1), last, newId),
    };
  });
}

/** −15s / +15s. A rest that's over afterwards is cleared. */
export function adjustRest(workout: LocalWorkout, deltaSeconds: number, now: string): LocalWorkout {
  if (!workout.rest) return workout;
  const endsAt = Date.parse(workout.rest.endsAt) + deltaSeconds * 1000;
  if (endsAt <= Date.parse(now)) return { ...workout, rest: null };
  return {
    ...workout,
    rest: {
      endsAt: new Date(endsAt).toISOString(),
      totalSeconds: Math.max(0, workout.rest.totalSeconds + deltaSeconds),
      notificationId: null,
      setId: workout.rest.setId,
    },
  };
}

export function clearRest(workout: LocalWorkout): LocalWorkout {
  return { ...workout, rest: null };
}

export function setRestNotificationId(workout: LocalWorkout, endsAt: string, notificationId: string) {
  // Ignore a late result for a rest that has changed in the meantime.
  if (workout.rest?.endsAt !== endsAt) return workout;
  return { ...workout, rest: { ...workout.rest, notificationId } };
}

/** Marks the workout completed. The end is never before the start (database check). */
export function endWorkout(workout: LocalWorkout, endedAt: string): LocalWorkout {
  const end = Math.max(Date.parse(endedAt), Date.parse(workout.startedAt));
  return { ...workout, status: 'completed', endedAt: new Date(end).toISOString(), rest: null };
}

export function completedSets(exercise: LocalExercise) {
  return exercise.sets.filter((set) => set.completedAt !== null);
}

/** Done = has at least one completed set; everything else counts as skipped. */
export function isExerciseDone(exercise: LocalExercise) {
  return exercise.status === 'done' && completedSets(exercise).length > 0;
}

export type WorkoutSummary = {
  durationMs: number;
  sets: number;
  exercises: number;
  skipped: number;
};

export function workoutSummary(workout: LocalWorkout, now: string): WorkoutSummary {
  const end = workout.endedAt ?? now;
  const done = workout.exercises.filter(isExerciseDone);
  return {
    durationMs: Math.max(0, Date.parse(end) - Date.parse(workout.startedAt)),
    sets: done.reduce((count, exercise) => count + completedSets(exercise).length, 0),
    exercises: done.length,
    skipped: workout.exercises.length - done.length,
  };
}

/** When the newest set was ticked off, for "End at last set". */
export function lastSetCompletedAt(workout: LocalWorkout): string | null {
  const times = workout.exercises
    .flatMap((exercise) => exercise.sets)
    .map((set) => set.completedAt)
    .filter((time): time is string => time !== null)
    .sort();
  return times.at(-1) ?? null;
}

/**
 * The `sync_workout` payload. Only completed sets are uploaded, and an
 * exercise without any is saved as skipped.
 */
export function toSyncPayload(workout: LocalWorkout): Json {
  return {
    id: workout.id,
    program_id: workout.programId,
    program_day_id: workout.programDayId,
    day_name: workout.dayName,
    program_week: workout.programWeek,
    status: 'completed',
    started_at: workout.startedAt,
    ended_at: workout.endedAt,
    exercises: workout.exercises.map((exercise) => {
      const done = isExerciseDone(exercise);
      return {
        id: exercise.id,
        exercise_id: exercise.exerciseId,
        exercise_name: exercise.exerciseName,
        position: exercise.position,
        status: done ? 'done' : 'skipped',
        swapped_from_exercise_id: exercise.swappedFromExerciseId,
        planned_sets: exercise.plannedSets,
        rep_min: exercise.repMin,
        rep_max: exercise.repMax,
        rest_seconds: exercise.restSeconds,
        sets: done
          ? completedSets(exercise).map((set, i) => ({
              id: set.id,
              set_number: i + 1,
              weight_kg: set.weightKg === null ? null : Math.round(set.weightKg * 100) / 100,
              reps: set.reps,
              duration_seconds: set.durationSeconds,
              distance_m: set.distanceM,
              rir: set.rir,
              set_type: set.setType,
              note: set.note,
              failed_last_rep: set.failedLastRep && (set.reps ?? 0) >= 1,
              reps_uncertain: set.repsUncertain,
              completed_at: set.completedAt,
            }))
          : [],
      };
    }),
  };
}

/**
 * "Last time" from the server, plus completed workouts of the same program
 * that are still waiting to sync on this device. The newest session wins.
 */
export function mergeLastTime(
  server: LastTimeMap,
  local: readonly LocalWorkout[],
  programId: string
): LastTimeMap {
  const merged: LastTimeMap = { ...server };
  for (const workout of local) {
    if (workout.status !== 'completed' || workout.programId !== programId) continue;
    for (const exercise of workout.exercises) {
      if (!isExerciseDone(exercise)) continue;
      const current = merged[exercise.exerciseId];
      // Server times end in "+00:00", device times in "Z", so compare instants.
      if (current && Date.parse(current.startedAt) >= Date.parse(workout.startedAt)) continue;
      merged[exercise.exerciseId] = {
        workoutId: workout.id,
        startedAt: workout.startedAt,
        sets: completedSets(exercise).map((set, i) => ({
          setNumber: i + 1,
          weightKg: set.weightKg,
          reps: set.reps,
          durationSeconds: set.durationSeconds,
          distanceM: set.distanceM,
          failedLastRep: set.failedLastRep,
          repsUncertain: set.repsUncertain,
        })),
      };
    }
  }
  return merged;
}
