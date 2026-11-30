import { useInProgressStored } from '@/features/workout/store';

/** A workout that was started on this device and not ended yet. */
export type InProgressWorkout = { id: string; dayName: string; startedAt: string };

/** The workout in progress on this device (SPEC 3.8 "Persistence & resume"), if any. */
export function useInProgressWorkout(): InProgressWorkout | null {
  const entry = useInProgressStored();
  if (!entry) return null;
  const { id, dayName, startedAt } = entry.workout;
  return { id, dayName, startedAt };
}
