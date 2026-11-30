import { z } from 'zod';

import type { Profile, ProfileUpdate } from '@/features/profile/api';
import { Constants } from '@/types/database.types';

/** Rest time choices in Settings, in seconds. */
export const REST_OPTIONS = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300] as const;

/** Weight step choices for the +/- buttons, in the user's unit. */
export const WEIGHT_STEP_OPTIONS: Record<Profile['unit'], readonly number[]> = {
  kg: [1, 1.25, 2.5, 5],
  lb: [2.5, 5, 10],
};

/** The step a unit starts with (SPEC 3.2): 2.5 kg / 5 lb. */
export const DEFAULT_WEIGHT_STEP: Record<Profile['unit'], number> = { kg: 2.5, lb: 5 };

/**
 * A settings change. Mirrors the database checks, so a bad value never
 * reaches the server (the constraints still enforce it there).
 */
export const profileUpdateSchema = z
  .object({
    unit: z.enum(Constants.public.Enums.weight_unit),
    default_rest_seconds: z.number().int().min(0).max(3600),
    weight_step: z.number().positive().max(50),
    show_rir: z.boolean(),
    show_set_type: z.boolean(),
    keep_awake: z.boolean(),
    timer_alert: z.enum(Constants.public.Enums.timer_alert),
    theme: z.enum(Constants.public.Enums.app_theme),
  })
  .partial()
  .strict();

/**
 * Changing the unit also resets the weight step to that unit's default,
 * because the step is stored in the current unit (2.5 kg ≠ 2.5 lb).
 */
export function withUnitDefaults(change: ProfileUpdate): ProfileUpdate {
  if (change.unit && change.weight_step === undefined) {
    return { ...change, weight_step: DEFAULT_WEIGHT_STEP[change.unit] };
  }
  return change;
}
