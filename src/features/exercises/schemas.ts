import { z } from 'zod';

import { Constants } from '@/types/database.types';

/** Equipment values used by the premade seed (SPEC section 5). */
export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
  'smith_machine',
  'ez_bar',
  'plate',
] as const;

export const TRACKING_TYPES = Constants.public.Enums.tracking_type;

export type Equipment = (typeof EQUIPMENT)[number];
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const equipmentSchema = z.enum(EQUIPMENT);

export const exerciseFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(100, 'Keep the name to 100 characters or fewer.'),
  muscleGroupId: z.string().min(1, 'Choose a muscle group.'),
  equipment: equipmentSchema.nullable(),
  trackingType: z.enum(TRACKING_TYPES, 'Choose what you track.'),
});

export type ExerciseFormValues = z.infer<typeof exerciseFormSchema>;

export const exerciseNoteSchema = z.object({
  note: z.string().max(5000, 'Keep the note to 5000 characters or fewer.'),
});

export type ExerciseNoteValues = z.infer<typeof exerciseNoteSchema>;

/** Route params are untrusted (deep links), so they are validated too. */
export const exerciseIdParamSchema = z.string().trim().min(1);

export const newExerciseNameParamSchema = z.string().trim().max(100).catch('');
