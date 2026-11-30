import { z } from 'zod';

// Route params are untrusted input (deep links), so they're validated too.

export const workoutIdParamSchema = z.string().trim().min(1);

/** The workout list filter. Missing, empty or invalid → all programs. */
export const programFilterParamSchema = z
  .string()
  .trim()
  .min(1)
  .nullable()
  .catch(null);
