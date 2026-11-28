import {
  equipmentSchema,
  type Equipment,
  type TrackingType,
} from '@/features/exercises/schemas';

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  cable: 'Cable',
  machine: 'Machine',
  bodyweight: 'Bodyweight',
  smith_machine: 'Smith machine',
  ez_bar: 'EZ bar',
  plate: 'Plate',
};

export const TRACKING_TYPE_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Weight + reps',
  bodyweight_reps: 'Bodyweight + reps',
  assisted_reps: 'Assisted + reps',
  time: 'Time',
  distance_time: 'Distance + time',
};

/** Equipment is stored as text, so unknown values fall back to the raw string. */
export function equipmentLabel(equipment: string | null) {
  if (!equipment) return null;
  const parsed = equipmentSchema.safeParse(equipment);
  return parsed.success ? EQUIPMENT_LABELS[parsed.data] : equipment;
}
