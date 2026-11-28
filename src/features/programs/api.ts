import type { PostgrestError } from '@supabase/supabase-js';

import {
  parseSetProgression,
  type PlanKind,
  type ScheduleMode,
  type SetProgression,
  type SlotInput,
} from '@/features/programs/schemas';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database.types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** One exercise in a day, shared by programs and splits. */
export type PlanExercise = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroupId: string | null;
  position: number;
  sets: number;
  repMin: number;
  repMax: number;
  restSeconds: number;
  setProgression: SetProgression | null;
};

/** One day, shared by programs (weekday) and splits (default weekday). */
export type PlanDay = {
  id: string;
  position: number;
  name: string;
  weekday: number | null;
  exercises: PlanExercise[];
};

export type ProgramSummary = Pick<
  Tables<'programs'>,
  | 'id'
  | 'template_id'
  | 'name'
  | 'status'
  | 'schedule_mode'
  | 'total_weeks'
  | 'start_date'
  | 'notes'
  | 'created_at'
  | 'updated_at'
>;

export type Program = ProgramSummary & { days: PlanDay[] };

export type SplitSummary = Pick<
  Tables<'split_templates'>,
  'id' | 'user_id' | 'slug' | 'name' | 'description' | 'default_weeks'
> & { dayCount: number };

export type Split = Omit<SplitSummary, 'dayCount'> & { days: PlanDay[] };

export type StartProgramInput = {
  templateId: string;
  name: string;
  scheduleMode: ScheduleMode;
  totalWeeks: number;
  startDate: string;
  /** One per split day (in day order), or null to use the split's defaults. */
  weekdays: number[] | null;
};

export type SplitInput = { name: string; description: string; defaultWeeks: number };

export type ProgramsServiceErrorCode =
  | 'not_found'
  | 'invalid'
  | 'conflict'
  | 'active_program'
  | 'network_error'
  | 'unexpected';

export class ProgramsServiceError extends Error {
  constructor(
    message: string,
    readonly code: ProgramsServiceErrorCode = 'unexpected'
  ) {
    super(message);
    this.name = 'ProgramsServiceError';
  }
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

const PROGRAM_COLUMNS =
  'id, template_id, name, status, schedule_mode, total_weeks, start_date, notes, created_at, updated_at';

const SLOT_COLUMNS =
  'id, exercise_id, position, sets, rep_min, rep_max, rest_seconds, set_progression, exercise:exercises(name, muscle_group_id)';

const PROGRAM_WITH_DAYS = `${PROGRAM_COLUMNS}, program_days(id, position, name, weekday, program_exercises(${SLOT_COLUMNS}))`;

const SPLIT_COLUMNS = 'id, user_id, slug, name, description, default_weeks';

const SPLIT_WITH_DAYS = `${SPLIT_COLUMNS}, template_days(id, position, name, default_weekday, template_exercises(${SLOT_COLUMNS}))`;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Also used by the dashboard, which reads program workouts and skips. */
export function mapError(error: PostgrestError, fallback: string): ProgramsServiceError {
  // Development only. `details` is left out on purpose: it can contain row values.
  if (__DEV__) {
    console.warn(`[programs] ${fallback}`, {
      code: error.code,
      message: error.message,
      hint: error.hint,
    });
  }

  // P0002: raised by the RPCs. PGRST116: .single() matched no row.
  if (error.code === 'P0002' || error.code === 'PGRST116') {
    return new ProgramsServiceError("That doesn't exist anymore.", 'not_found');
  }
  // 22023: RPC argument checks. Their messages are written for people.
  if (error.code === '22023') {
    return new ProgramsServiceError(`${error.message}.`, 'invalid');
  }
  // 23505: programs_one_active_per_user (another device activated one).
  if (error.code === '23505') {
    return new ProgramsServiceError(
      'Another program became active in the meantime. Pull to refresh and try again.',
      'conflict'
    );
  }
  const message = error.message.toLowerCase();
  if (message.includes('network') || message.includes('fetch')) {
    return new ProgramsServiceError(
      "You're offline. Check your connection and try again.",
      'network_error'
    );
  }
  return new ProgramsServiceError(fallback);
}

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

type SlotRow = {
  id: string;
  exercise_id: string;
  position: number;
  sets: number;
  rep_min: number;
  rep_max: number;
  rest_seconds: number;
  set_progression: unknown;
  exercise: { name: string; muscle_group_id: string } | null;
};

function toPlanExercise(row: SlotRow): PlanExercise {
  return {
    id: row.id,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise?.name ?? 'Unknown exercise',
    muscleGroupId: row.exercise?.muscle_group_id ?? null,
    position: row.position,
    sets: row.sets,
    repMin: row.rep_min,
    repMax: row.rep_max,
    restSeconds: row.rest_seconds,
    setProgression: parseSetProgression(row.set_progression),
  };
}

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

function toPlanDay(
  day: { id: string; position: number; name: string },
  weekday: number | null,
  slots: SlotRow[]
): PlanDay {
  return {
    id: day.id,
    position: day.position,
    name: day.name,
    weekday,
    exercises: slots.map(toPlanExercise).sort(byPosition),
  };
}

function slotRow(slot: SlotInput) {
  return {
    sets: slot.sets,
    rep_min: slot.repMin,
    rep_max: slot.repMax,
    rest_seconds: slot.restSeconds,
    set_progression: slot.setProgression,
  };
}

/** New exercises get sensible defaults; the user adjusts them afterwards. */
export const DEFAULT_SLOT: SlotInput = {
  sets: 3,
  repMin: 8,
  repMax: 12,
  restSeconds: 90,
  setProgression: null,
};

// ---------------------------------------------------------------------------
// Splits (templates)
// ---------------------------------------------------------------------------

export const splitsService = {
  /** Premade splits plus the user's own (RLS). */
  async listSplits(): Promise<SplitSummary[]> {
    const { data, error } = await supabase
      .from('split_templates')
      .select(`${SPLIT_COLUMNS}, template_days(id)`)
      .order('name');

    if (error) throw mapError(error, 'Unable to load splits.');
    return data.map(({ template_days, ...split }) => ({ ...split, dayCount: template_days.length }));
  },

  async getSplit(id: string): Promise<Split | null> {
    const { data, error } = await supabase
      .from('split_templates')
      .select(SPLIT_WITH_DAYS)
      .eq('id', id)
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load the split.');
    if (!data) return null;

    const { template_days, ...split } = data;
    return {
      ...split,
      days: template_days
        .map((day) => toPlanDay(day, day.default_weekday, day.template_exercises))
        .sort(byPosition),
    };
  },

  async createSplit(input: SplitInput): Promise<string> {
    const { data, error } = await supabase
      .from('split_templates')
      .insert({
        name: input.name.trim(),
        description: input.description.trim() || null,
        default_weeks: input.defaultWeeks,
      })
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to create the split. Try again.');
    return data.id;
  },

  async updateSplit(id: string, input: SplitInput): Promise<void> {
    const { error } = await supabase
      .from('split_templates')
      .update({
        name: input.name.trim(),
        description: input.description.trim() || null,
        default_weeks: input.defaultWeeks,
      })
      .eq('id', id)
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to save the split. Try again.');
  },

  /** Programs started from it keep working (their template link becomes null). */
  async deleteSplit(id: string): Promise<void> {
    const { error } = await supabase
      .from('split_templates')
      .delete()
      .eq('id', id)
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to delete the split. Try again.');
  },

  async addDay(templateId: string, position: number, name: string): Promise<string> {
    const { data, error } = await supabase
      .from('template_days')
      .insert({ template_id: templateId, position, name: name.trim() })
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to add the day. Try again.');
    return data.id;
  },

  async removeDay(dayId: string): Promise<void> {
    const { error } = await supabase
      .from('template_days')
      .delete()
      .eq('id', dayId)
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to remove the day. Try again.');
  },

  async setDefaultWeekday(dayId: string, weekday: number | null): Promise<void> {
    const { error } = await supabase
      .from('template_days')
      .update({ default_weekday: weekday })
      .eq('id', dayId)
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to save the weekday. Try again.');
  },
};

// ---------------------------------------------------------------------------
// Programs
// ---------------------------------------------------------------------------

function toProgram(
  data: ProgramSummary & {
    program_days: {
      id: string;
      position: number;
      name: string;
      weekday: number | null;
      program_exercises: SlotRow[];
    }[];
  }
): Program {
  const { program_days, ...program } = data;
  return {
    ...program,
    days: program_days
      .map((day) => toPlanDay(day, day.weekday, day.program_exercises))
      .sort(byPosition),
  };
}

export const programsService = {
  /** All of the user's programs (active, saved, completed), newest first. */
  async listPrograms(): Promise<ProgramSummary[]> {
    const { data, error } = await supabase
      .from('programs')
      .select(PROGRAM_COLUMNS)
      .order('updated_at', { ascending: false });

    if (error) throw mapError(error, 'Unable to load your programs.');
    return data;
  },

  async getActiveProgram(): Promise<Program | null> {
    const { data, error } = await supabase
      .from('programs')
      .select(PROGRAM_WITH_DAYS)
      .eq('status', 'active')
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load your program.');
    return data ? toProgram(data) : null;
  },

  async getProgram(id: string): Promise<Program | null> {
    const { data, error } = await supabase
      .from('programs')
      .select(PROGRAM_WITH_DAYS)
      .eq('id', id)
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load the program.');
    return data ? toProgram(data) : null;
  },

  /** Copies the split into a new active program. Any active program is completed. */
  async startProgram(input: StartProgramInput): Promise<string> {
    const { data, error } = await supabase.rpc('start_program', {
      p_template_id: input.templateId,
      p_schedule_mode: input.scheduleMode,
      p_total_weeks: input.totalWeeks,
      p_start_date: input.startDate,
      p_name: input.name.trim() || undefined,
      p_weekdays: input.weekdays ?? undefined,
    });

    if (error) throw mapError(error, 'Unable to start the program. Try again.');
    return data;
  },

  async revertProgram(id: string): Promise<void> {
    const { error } = await supabase.rpc('revert_program', { p_program_id: id });
    if (error) throw mapError(error, 'Unable to revert the program. Try again.');
  },

  /** Copies the program as a saved copy. Returns the copy's id. */
  async duplicateProgram(id: string, name: string): Promise<string> {
    const { data, error } = await supabase.rpc('duplicate_program', {
      p_program_id: id,
      p_name: name.trim(),
    });

    if (error) throw mapError(error, 'Unable to save a copy. Try again.');
    return data;
  },

  /** Completes the current active program and activates this one, starting today. */
  async activateProgram(id: string, startDate: string): Promise<void> {
    const { error } = await supabase.rpc('activate_program', {
      p_program_id: id,
      p_start_date: startDate,
    });
    if (error) throw mapError(error, 'Unable to activate the program. Try again.');
  },

  async updateDetails(id: string, input: { name: string; notes: string }): Promise<void> {
    const { error } = await supabase
      .from('programs')
      .update({ name: input.name.trim(), notes: input.notes.trim() || null })
      .eq('id', id)
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to save the program. Try again.');
  },

  async setTotalWeeks(id: string, totalWeeks: number): Promise<void> {
    const { error } = await supabase
      .from('programs')
      .update({ total_weeks: totalWeeks })
      .eq('id', id)
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to extend the program. Try again.');
  },

  /**
   * Weekdays are one per day, in day order. In "next in sequence" mode a day
   * may have none.
   */
  async setSchedule(id: string, scheduleMode: ScheduleMode, weekdays: (number | null)[]) {
    const { error } = await supabase.rpc('set_program_schedule', {
      p_program_id: id,
      p_schedule_mode: scheduleMode,
      // Postgres integer[] accepts null elements; the generated type can't express that.
      p_weekdays: weekdays as number[],
    });
    if (error) throw mapError(error, 'Unable to save the schedule. Try again.');
  },

  /** Only programs that aren't active can be deleted (enforced by RLS). */
  async deleteProgram(id: string): Promise<void> {
    const { data, error } = await supabase
      .from('programs')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) throw mapError(error, 'Unable to delete the program. Try again.');
    if (data.length === 0) {
      throw new ProgramsServiceError(
        "The active program can't be deleted. Activate another one first.",
        'active_program'
      );
    }
  },
};

// ---------------------------------------------------------------------------
// Days and exercises, for programs and splits alike
// ---------------------------------------------------------------------------

export const planService = {
  async renameDay(kind: PlanKind, dayId: string, name: string): Promise<void> {
    const { error } =
      kind === 'program'
        ? await supabase.from('program_days').update({ name: name.trim() }).eq('id', dayId).select('id').single()
        : await supabase.from('template_days').update({ name: name.trim() }).eq('id', dayId).select('id').single();

    if (error) throw mapError(error, 'Unable to rename the day. Try again.');
  },

  async reorderDays(kind: PlanKind, planId: string, dayIds: string[]): Promise<void> {
    const { error } =
      kind === 'program'
        ? await supabase.rpc('reorder_program_days', { p_program_id: planId, p_ids: dayIds })
        : await supabase.rpc('reorder_template_days', { p_template_id: planId, p_ids: dayIds });

    if (error) throw mapError(error, 'Unable to reorder the days. Try again.');
  },

  async addExercise(
    kind: PlanKind,
    dayId: string,
    exerciseId: string,
    position: number,
    slot: SlotInput = DEFAULT_SLOT
  ): Promise<void> {
    const row = { exercise_id: exerciseId, position, ...slotRow(slot) };
    const { error } =
      kind === 'program'
        ? await supabase.from('program_exercises').insert({ program_day_id: dayId, ...row })
        : await supabase.from('template_exercises').insert({ template_day_id: dayId, ...row });

    if (error) throw mapError(error, 'Unable to add the exercise. Try again.');
  },

  async updateExercise(kind: PlanKind, slotId: string, slot: SlotInput): Promise<void> {
    const { error } =
      kind === 'program'
        ? await supabase.from('program_exercises').update(slotRow(slot)).eq('id', slotId).select('id').single()
        : await supabase.from('template_exercises').update(slotRow(slot)).eq('id', slotId).select('id').single();

    if (error) throw mapError(error, 'Unable to save the exercise. Try again.');
  },

  /** Replaces the exercise but keeps sets, reps, rest and progression. */
  async swapExercise(kind: PlanKind, slotId: string, exerciseId: string): Promise<void> {
    const change = { exercise_id: exerciseId };
    const { error } =
      kind === 'program'
        ? await supabase.from('program_exercises').update(change).eq('id', slotId).select('id').single()
        : await supabase.from('template_exercises').update(change).eq('id', slotId).select('id').single();

    if (error) throw mapError(error, 'Unable to swap the exercise. Try again.');
  },

  async removeExercise(kind: PlanKind, slotId: string): Promise<void> {
    const { error } =
      kind === 'program'
        ? await supabase.from('program_exercises').delete().eq('id', slotId).select('id').single()
        : await supabase.from('template_exercises').delete().eq('id', slotId).select('id').single();

    if (error) throw mapError(error, 'Unable to remove the exercise. Try again.');
  },

  async reorderExercises(kind: PlanKind, dayId: string, slotIds: string[]): Promise<void> {
    const { error } =
      kind === 'program'
        ? await supabase.rpc('reorder_program_exercises', { p_program_day_id: dayId, p_ids: slotIds })
        : await supabase.rpc('reorder_template_exercises', { p_template_day_id: dayId, p_ids: slotIds });

    if (error) throw mapError(error, 'Unable to reorder the exercises. Try again.');
  },
};
