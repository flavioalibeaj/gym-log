import type { TrackingType } from '@/features/exercises/schemas';
import type { SetType } from '@/features/workout/schemas';
import { formatWeight, type WeightUnit } from '@/features/workout/units';

export const SET_TYPE_LABELS: Record<SetType, string> = { warmup: 'Warm-up', working: 'Working', drop: 'Drop' };

/** The values of a logged set, as "Last time" and history show them. */
export type SetValues = {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceM: number | null;
  failedLastRep: boolean;
  repsUncertain: boolean;
};

/** "10", "10f", "8?", "10f?" (SPEC 3.8 rep markers). */
export function formatReps(reps: number | null, failed: boolean, uncertain: boolean) {
  if (reps === null) return '–';
  return `${reps}${failed ? 'f' : ''}${uncertain ? '?' : ''}`;
}

/** Completed reps: a failed set counts as reps − 1 (SPEC 3.8). */
export function completedReps(reps: number | null, failed: boolean) {
  if (reps === null) return null;
  return failed ? Math.max(0, reps - 1) : reps;
}

/** "1:30", "45s". */
export function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

/** "1:05:12" or "12:04": the running workout timer. */
export function formatElapsed(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** "0:45": the rest countdown (never negative). */
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** "80 kg × 8f", "+10 kg × 6", "−20 kg × 8", "1:30", "2.5 km in 12:00". */
export function formatSet(set: SetValues, trackingType: TrackingType, unit: WeightUnit) {
  const reps = formatReps(set.reps, set.failedLastRep, set.repsUncertain);
  const weight = set.weightKg === null ? null : `${formatWeight(set.weightKg, unit)} ${unit}`;

  switch (trackingType) {
    case 'weight_reps':
      return weight ? `${weight} × ${reps}` : reps;
    case 'bodyweight_reps':
      return weight && set.weightKg ? `+${weight} × ${reps}` : reps;
    case 'assisted_reps':
      return weight && set.weightKg ? `−${weight} × ${reps}` : reps;
    case 'time':
      return set.durationSeconds === null ? '–' : formatDuration(set.durationSeconds);
    case 'distance_time': {
      const distance = set.distanceM === null ? null : `${Math.round(set.distanceM) / 1000} km`;
      const time = set.durationSeconds === null ? null : formatDuration(set.durationSeconds);
      if (distance && time) return `${distance} in ${time}`;
      return distance ?? time ?? '–';
    }
  }
}

/** "80 kg × 8, 80 kg × 8f, 77.5 kg × 7?" for the "Last time" line. */
export function formatSets(sets: readonly SetValues[], trackingType: TrackingType, unit: WeightUnit) {
  return sets.map((set) => formatSet(set, trackingType, unit)).join(', ');
}

/** "5:42 PM"-style local time, for "End at last set". */
export function formatClock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
