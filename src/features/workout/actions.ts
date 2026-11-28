import { randomUUID } from 'expo-crypto';

import type { Profile } from '@/features/profile/api';
import type { PlanDay } from '@/features/programs/api';
import { cancelRestEnd, prepareRestNotifications, scheduleRestEnd } from '@/features/workout/rest-notifications';
import type { LocalWorkout, RestTimer } from '@/features/workout/schemas';
import {
  addSet,
  adjustRest,
  clearRest,
  createWorkout,
  endWorkout,
  removeLastSet,
  setExerciseSkipped,
  setRestNotificationId,
  swapExercise,
  toggleSetComplete,
  updateSet,
  type ExerciseInfo,
  type LastTime,
  type LastTimeMap,
  type SetPatch,
} from '@/features/workout/session';
import { workoutStore, type WorkoutStore } from '@/features/workout/store';

type TimerAlert = Profile['timer_alert'];

/** Device-generated ids (SPEC 3.10), so an upload retry never creates duplicates. */
export const newId = () => randomUUID();

const nowIso = () => new Date().toISOString();

/** Keeps the scheduled notification in step with the stored rest timer. */
function syncRestNotification(
  store: WorkoutStore,
  workoutId: string,
  before: RestTimer | null,
  after: RestTimer | null,
  alert: TimerAlert
) {
  if (before?.endsAt === after?.endsAt) return;
  void cancelRestEnd(before?.notificationId);
  if (!after) return;
  const { endsAt } = after;
  void scheduleRestEnd(endsAt, alert).then((notificationId) => {
    if (!notificationId) return;
    const updated = store.update(workoutId, (workout) =>
      setRestNotificationId(workout, endsAt, notificationId)
    );
    // The rest changed while scheduling: this notification is stale.
    if (updated?.rest?.notificationId !== notificationId) void cancelRestEnd(notificationId);
  });
}

type StartInput = {
  userId: string;
  programId: string;
  day: PlanDay;
  week: number;
  exercises: readonly ExerciseInfo[];
  lastTime: LastTimeMap;
};

/**
 * Starts a workout on the device, or returns the one already in progress
 * (there's only ever one).
 */
export function startWorkout(input: StartInput, store = workoutStore): LocalWorkout {
  const existing = store.inProgress();
  if (existing) return existing.workout;

  const workout = createWorkout({ ...input, id: newId(), now: nowIso(), newId });
  store.put(workout);
  // Ask for notification permission now, before the first rest.
  void prepareRestNotifications();
  return workout;
}

/** Discards a workout: it's removed from the device and never uploaded. */
export function discardWorkout(id: string, store = workoutStore) {
  const entry = store.get(id);
  if (!entry) return;
  void cancelRestEnd(entry.workout.rest?.notificationId);
  store.remove(id);
}

/** Every change of the workout screen, written to SQLite right away. */
export function workoutActions(id: string, alert: TimerAlert, store = workoutStore) {
  function change(apply: (workout: LocalWorkout) => LocalWorkout) {
    const before = store.get(id)?.workout ?? null;
    const after = store.update(id, apply);
    if (before && after) syncRestNotification(store, id, before.rest, after.rest, alert);
    return after;
  }

  return {
    updateSet: (exerciseId: string, setId: string, patch: SetPatch) =>
      change((workout) => updateSet(workout, exerciseId, setId, patch)),
    toggleSet: (exerciseId: string, setId: string) =>
      change((workout) => toggleSetComplete(workout, exerciseId, setId, nowIso())),
    addSet: (exerciseId: string) => change((workout) => addSet(workout, exerciseId, newId)),
    removeSet: (exerciseId: string) => change((workout) => removeLastSet(workout, exerciseId)),
    setSkipped: (exerciseId: string, skipped: boolean) =>
      change((workout) => setExerciseSkipped(workout, exerciseId, skipped)),
    swap: (exerciseId: string, replacement: ExerciseInfo, last: LastTime | undefined) =>
      change((workout) => swapExercise(workout, exerciseId, replacement, last, newId)),
    adjustRest: (deltaSeconds: number) => change((workout) => adjustRest(workout, deltaSeconds, nowIso())),
    skipRest: () => change(clearRest),
    end: (endedAt: string = nowIso()) => change((workout) => endWorkout(workout, endedAt)),
    discard: () => discardWorkout(id, store),
  };
}

export type WorkoutActions = ReturnType<typeof workoutActions>;
