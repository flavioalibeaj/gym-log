/** A workout that was started on this device and not ended yet. */
export type InProgressWorkout = { id: string; dayName: string };

/**
 * The workout in progress, if any. Workouts in progress live in local SQLite
 * (SPEC 3.10), which arrives in phase 6. Until then there is never one, and
 * the dashboard shows "Start workout".
 */
export function useInProgressWorkout(): InProgressWorkout | null {
  return null;
}
