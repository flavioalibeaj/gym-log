import { z } from 'zod';

import { TRACKING_TYPES } from '@/features/exercises/schemas';
import { Constants } from '@/types/database.types';

export const SET_TYPES = Constants.public.Enums.set_type;
export type SetType = (typeof SET_TYPES)[number];

export const MAX_SET_NOTE = 1000;
export const MAX_RIR = 10;
export const MAX_REPS_LOGGED = 1000;
export const MAX_WEIGHT_KG = 2000;
export const MAX_DURATION_SECONDS = 86_400;
/** A workout open longer than this asks whether the user forgot to end it (SPEC 3.8). */
export const FORGOT_TO_END_MS = 4 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// The local workout document (SQLite). It's read back from the device, so it
// is validated like any other untrusted input.
// ---------------------------------------------------------------------------

const isoDateTime = z.iso.datetime({ offset: true });

export const localSetSchema = z.object({
  id: z.string().min(1),
  setNumber: z.int().min(1),
  /** Always kg (SPEC 2.4). Added weight (bodyweight) or assistance (assisted). */
  weightKg: z.number().min(0).max(MAX_WEIGHT_KG).nullable(),
  /** The number as entered: 10 for "10f". */
  reps: z.int().min(0).max(MAX_REPS_LOGGED).nullable(),
  durationSeconds: z.int().min(0).max(MAX_DURATION_SECONDS).nullable(),
  distanceM: z.number().min(0).nullable(),
  rir: z.int().min(0).max(MAX_RIR).nullable(),
  setType: z.enum(SET_TYPES).nullable(),
  note: z.string().max(MAX_SET_NOTE).nullable(),
  failedLastRep: z.boolean(),
  repsUncertain: z.boolean(),
  completedAt: isoDateTime.nullable(),
});
export type LocalSet = z.infer<typeof localSetSchema>;

export const localExerciseSchema = z.object({
  id: z.string().min(1),
  exerciseId: z.string().min(1),
  exerciseName: z.string().min(1),
  trackingType: z.enum(TRACKING_TYPES),
  muscleGroupId: z.string().nullable(),
  /** The program slot it came from, for "Make permanent". */
  programExerciseId: z.string().nullable(),
  position: z.int().min(0),
  status: z.enum(['done', 'skipped']),
  swappedFromExerciseId: z.string().nullable(),
  plannedSets: z.int().min(0),
  repMin: z.int().min(1),
  repMax: z.int().min(1),
  restSeconds: z.int().min(0),
  sets: z.array(localSetSchema),
});
export type LocalExercise = z.infer<typeof localExerciseSchema>;

export const restTimerSchema = z.object({
  /** When the rest ends. Stored instead of a countdown, so it survives the app being killed. */
  endsAt: isoDateTime,
  /** The full rest length, for the progress bar. */
  totalSeconds: z.int().min(0),
  notificationId: z.string().nullable(),
  /** The set whose tick started this rest: it can be un-ticked until the rest is over. Missing in older documents. */
  setId: z.string().nullable().default(null),
});
export type RestTimer = z.infer<typeof restTimerSchema>;

export const localWorkoutSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  programId: z.string().nullable(),
  programDayId: z.string().nullable(),
  dayName: z.string().min(1),
  programWeek: z.int().min(1).nullable(),
  status: z.enum(['in_progress', 'completed']),
  startedAt: isoDateTime,
  endedAt: isoDateTime.nullable(),
  rest: restTimerSchema.nullable(),
  exercises: z.array(localExerciseSchema),
});
export type LocalWorkout = z.infer<typeof localWorkoutSchema>;

/** Parses a stored document, or null if it's unreadable. */
export function parseLocalWorkout(json: string): LocalWorkout | null {
  try {
    const result = localWorkoutSchema.safeParse(JSON.parse(json));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Set inputs. Set rows save on every change (no submit button), so they use
// these parsers instead of a form.
// ---------------------------------------------------------------------------

export type RepsInput = { reps: number | null; failed: boolean; uncertain: boolean };

const REPS_INPUT = /^(\d{0,4})\s*([f?]*)$/;

/**
 * "10" → 10. "10f" → 10, failed. "8?" → 8, unsure. "10f?" / "10?f" → both.
 * Returns null when the text isn't a rep count. Markers typed in the field
 * only ever turn the toggles on.
 */
export function parseRepsInput(text: string): RepsInput | null {
  const match = REPS_INPUT.exec(text.trim().toLowerCase());
  if (!match) return null;
  const [, digits, markers] = match;
  const reps = digits ? Number(digits) : null;
  if (reps !== null && reps > MAX_REPS_LOGGED) return null;
  return { reps, failed: markers.includes('f'), uncertain: markers.includes('?') };
}

/** "82.5", "82,5" → 82.5. Empty → null. Returns undefined when invalid. */
export function parseDecimalInput(text: string): number | null | undefined {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  const result = z.coerce.number().min(0).safeParse(trimmed);
  if (!result.success || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return undefined;
  return result.data;
}

/** "90" → 90 s, "1:30" → 90 s. Empty → null. Returns undefined when invalid. */
export function parseDurationInput(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const match = /^(?:(\d{1,3}):)?(\d{1,5})$/.exec(trimmed);
  if (!match) return undefined;
  const minutes = match[1] ? Number(match[1]) : 0;
  const seconds = Number(match[2]);
  if (match[1] && seconds >= 60) return undefined;
  const total = minutes * 60 + seconds;
  return total > MAX_DURATION_SECONDS ? undefined : total;
}

/** RIR 0–10. Empty → null. Returns undefined when invalid. */
export function parseRirInput(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const result = z.coerce.number().int().min(0).max(MAX_RIR).safeParse(trimmed);
  return result.success && /^\d+$/.test(trimmed) ? result.data : undefined;
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

export const setNoteFormSchema = z.object({
  note: z.string().trim().max(MAX_SET_NOTE, `Keep the note to ${MAX_SET_NOTE} characters or fewer.`),
});
export type SetNoteFormValues = z.infer<typeof setNoteFormSchema>;

// ---------------------------------------------------------------------------
// Route params
// ---------------------------------------------------------------------------

export const workoutParamsSchema = z.union([
  z.object({
    id: z.literal('new'),
    dayId: z.string().trim().min(1),
    week: z.coerce.number().int().min(1).max(104),
  }),
  z.object({ id: z.string().trim().min(1).refine((id) => id !== 'new') }),
]);
export type WorkoutParams = z.infer<typeof workoutParamsSchema>;
