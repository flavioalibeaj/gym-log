import { z } from 'zod';

import { Constants } from '@/types/database.types';

export const SCHEDULE_MODES = Constants.public.Enums.schedule_mode;
export type ScheduleMode = (typeof SCHEDULE_MODES)[number];

export const PROGRAM_STATUSES = Constants.public.Enums.program_status;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];

export const MAX_WEEKS = 104;
export const MAX_SETS = 20;
export const MAX_REPS = 100;
export const MAX_REST_SECONDS = 3600;

// ---------------------------------------------------------------------------
// Stored data
// ---------------------------------------------------------------------------

/**
 * Matches private.is_valid_set_progression in the database: a non-empty list
 * of {from_week >= 1, sets 1..20} with strictly increasing from_week.
 */
export const setProgressionSchema = z
  .array(
    z.strictObject({
      from_week: z.int().min(1),
      sets: z.int().min(1).max(MAX_SETS),
    })
  )
  .min(1)
  .refine(
    (steps) => steps.every((step, i) => i === 0 || step.from_week > steps[i - 1].from_week),
    'Weeks must increase.'
  );

export type SetProgression = z.infer<typeof setProgressionSchema>;

/** Stored jsonb is untrusted: anything invalid reads as "no progression". */
export function parseSetProgression(value: unknown): SetProgression | null {
  const parsed = setProgressionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// ---------------------------------------------------------------------------
// Form helpers
// ---------------------------------------------------------------------------

/** A whole number typed into a text field, within [min, max]. */
function intString(label: string, min: number, max: number) {
  return z
    .string()
    .trim()
    .min(1, { message: `Enter ${label}.`, abort: true })
    .regex(/^\d+$/, { message: `Enter ${label} as a whole number.`, abort: true })
    .refine((value) => {
      const n = Number(value);
      return n >= min && n <= max;
    }, `${label[0].toUpperCase()}${label.slice(1)} must be between ${min} and ${max}.`);
}

const weekdaySchema = z.int().min(0).max(6).nullable();

/** In fixed-weekday mode every day needs its own weekday. */
function checkWeekdays(
  mode: ScheduleMode,
  weekdays: readonly (number | null)[],
  ctx: z.RefinementCtx,
  path: string = 'weekdays'
) {
  if (mode !== 'fixed_weekdays') return;
  const seen = new Set<number>();
  weekdays.forEach((weekday, i) => {
    if (weekday === null) {
      ctx.addIssue({ code: 'custom', message: 'Choose a weekday.', path: [path, i] });
      return;
    }
    if (seen.has(weekday)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Each weekday can only be used once.',
        path: [path, i],
      });
    }
    seen.add(weekday);
  });
}

// ---------------------------------------------------------------------------
// Start a program
// ---------------------------------------------------------------------------

export const isoDateSchema = z.iso.date('Choose a start date.');

export const startProgramFormSchema = z
  .object({
    name: z.string().trim().max(100, 'Keep the name to 100 characters or fewer.'),
    scheduleMode: z.enum(SCHEDULE_MODES),
    totalWeeks: intString('the number of weeks', 1, MAX_WEEKS),
    startDate: isoDateSchema,
    weekdays: z.array(weekdaySchema),
  })
  .superRefine((values, ctx) => checkWeekdays(values.scheduleMode, values.weekdays, ctx));

export type StartProgramFormValues = z.infer<typeof startProgramFormSchema>;

// ---------------------------------------------------------------------------
// Program schedule (mode, day order, weekdays)
// ---------------------------------------------------------------------------

export const scheduleFormSchema = z
  .object({
    scheduleMode: z.enum(SCHEDULE_MODES),
    days: z.array(z.object({ id: z.string(), name: z.string(), weekday: weekdaySchema })),
  })
  .superRefine((values, ctx) =>
    checkWeekdays(
      values.scheduleMode,
      values.days.map((day) => day.weekday),
      ctx,
      'days'
    )
  );

export type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;

// ---------------------------------------------------------------------------
// Program details, duplicate
// ---------------------------------------------------------------------------

const programNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(100, 'Keep the name to 100 characters or fewer.');

export const programDetailsFormSchema = z.object({
  name: programNameSchema,
  notes: z.string().max(5000, 'Keep the notes to 5000 characters or fewer.'),
});

export type ProgramDetailsFormValues = z.infer<typeof programDetailsFormSchema>;

export const duplicateFormSchema = z.object({ name: programNameSchema });

export type DuplicateFormValues = z.infer<typeof duplicateFormSchema>;

// ---------------------------------------------------------------------------
// Custom split
// ---------------------------------------------------------------------------

export const splitFormSchema = z.object({
  name: programNameSchema,
  description: z.string().max(2000, 'Keep the description to 2000 characters or fewer.'),
  defaultWeeks: intString('the number of weeks', 1, MAX_WEEKS),
});

export type SplitFormValues = z.infer<typeof splitFormSchema>;

export const dayFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a day name.')
    .max(50, 'Keep the day name to 50 characters or fewer.'),
});

export type DayFormValues = z.infer<typeof dayFormSchema>;

// ---------------------------------------------------------------------------
// One exercise in a day (sets, reps, rest, progression)
// ---------------------------------------------------------------------------

export const exerciseSlotFormSchema = z
  .object({
    sets: intString('the sets', 1, MAX_SETS),
    repMin: intString('the minimum reps', 1, MAX_REPS),
    repMax: intString('the maximum reps', 1, MAX_REPS),
    restSeconds: intString('the rest time', 0, MAX_REST_SECONDS),
    progression: z.array(
      z.object({
        fromWeek: intString('the week', 1, MAX_WEEKS),
        sets: intString('the sets', 1, MAX_SETS),
      })
    ),
  })
  .superRefine((values, ctx) => {
    if (Number(values.repMin) > Number(values.repMax)) {
      ctx.addIssue({
        code: 'custom',
        message: 'The maximum must be at least the minimum.',
        path: ['repMax'],
      });
    }
    values.progression.forEach((step, i) => {
      if (i === 0) return;
      if (Number(step.fromWeek) <= Number(values.progression[i - 1].fromWeek)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Each step must start in a later week.',
          path: ['progression', i, 'fromWeek'],
        });
      }
    });
  });

export type ExerciseSlotFormValues = z.infer<typeof exerciseSlotFormSchema>;

export type SlotInput = {
  sets: number;
  repMin: number;
  repMax: number;
  restSeconds: number;
  setProgression: SetProgression | null;
};

/** Converts validated form values to the numbers the API stores. */
export function toSlotInput(values: ExerciseSlotFormValues): SlotInput {
  return {
    sets: Number(values.sets),
    repMin: Number(values.repMin),
    repMax: Number(values.repMax),
    restSeconds: Number(values.restSeconds),
    setProgression:
      values.progression.length === 0
        ? null
        : values.progression.map((step) => ({
            from_week: Number(step.fromWeek),
            sets: Number(step.sets),
          })),
  };
}

export function toSlotFormValues(slot: SlotInput): ExerciseSlotFormValues {
  return {
    sets: String(slot.sets),
    repMin: String(slot.repMin),
    repMax: String(slot.repMax),
    restSeconds: String(slot.restSeconds),
    progression: (slot.setProgression ?? []).map((step) => ({
      fromWeek: String(step.from_week),
      sets: String(step.sets),
    })),
  };
}

// ---------------------------------------------------------------------------
// Route params (untrusted: deep links)
// ---------------------------------------------------------------------------

export const idParamSchema = z.string().trim().min(1);

export const planKindSchema = z.enum(['program', 'split']);
export type PlanKind = z.infer<typeof planKindSchema>;

export const planRefSchema = z.object({ kind: planKindSchema, planId: idParamSchema });
export type PlanRef = z.infer<typeof planRefSchema>;

export const dayRefSchema = planRefSchema.extend({ dayId: idParamSchema });
export type DayRef = z.infer<typeof dayRefSchema>;

export const slotRefSchema = dayRefSchema.extend({ slotId: idParamSchema });
export type SlotRef = z.infer<typeof slotRefSchema>;

export const pickExerciseParamsSchema = z.discriminatedUnion('mode', [
  dayRefSchema.extend({ mode: z.literal('add') }),
  dayRefSchema.extend({ mode: z.literal('swap'), slotId: idParamSchema }),
]);
export type PickExerciseParams = z.infer<typeof pickExerciseParamsSchema>;
