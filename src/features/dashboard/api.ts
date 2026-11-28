import type { LoggedWorkout } from '@/features/dashboard/today';
import { mapError } from '@/features/programs/api';
import { toIsoDate } from '@/features/programs/schedule';
import { supabase } from '@/lib/supabase';

/** The most recent completed workout, from any program. */
export type LastSession = {
  id: string;
  dayName: string;
  startedAt: string;
  endedAt: string | null;
  /** Sets ticked off as done. */
  setCount: number;
};

type WorkoutRow = { program_day_id: string | null; program_week: number | null; started_at: string };

function toLoggedWorkout(row: WorkoutRow): LoggedWorkout {
  return {
    programDayId: row.program_day_id,
    programWeek: row.program_week,
    // The user's local calendar day, like every other date in the app.
    date: toIsoDate(new Date(row.started_at)),
  };
}

const WORKOUT_COLUMNS = 'program_day_id, program_week, started_at';

export const dashboardService = {
  /** Completed workouts of a program in one program week. */
  async listWeekWorkouts(programId: string, week: number): Promise<LoggedWorkout[]> {
    const { data, error } = await supabase
      .from('workouts')
      .select(WORKOUT_COLUMNS)
      .eq('program_id', programId)
      .eq('program_week', week)
      .eq('status', 'completed');

    if (error) throw mapError(error, 'Unable to load this week’s workouts.');
    return data.map(toLoggedWorkout);
  },

  /** The most recent completed workout of a program, for "next in sequence". */
  async getLastProgramWorkout(programId: string): Promise<LoggedWorkout | null> {
    const { data, error } = await supabase
      .from('workouts')
      .select(WORKOUT_COLUMNS)
      .eq('program_id', programId)
      .eq('status', 'completed')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load your last workout.');
    return data ? toLoggedWorkout(data) : null;
  },

  async getLastSession(): Promise<LastSession | null> {
    const { data, error } = await supabase
      .from('workouts')
      .select('id, day_name, started_at, ended_at, workout_exercises(workout_sets(completed_at))')
      .eq('status', 'completed')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load your last session.');
    if (!data) return null;

    const setCount = data.workout_exercises
      .flatMap((exercise) => exercise.workout_sets)
      .filter((set) => set.completed_at !== null).length;

    return {
      id: data.id,
      dayName: data.day_name,
      startedAt: data.started_at,
      endedAt: data.ended_at,
      setCount,
    };
  },

  /** Day ids skipped in one program week. */
  async listSkippedDayIds(programId: string, week: number): Promise<string[]> {
    const { data, error } = await supabase
      .from('program_day_skips')
      .select('program_day_id, program_days!inner(program_id)')
      .eq('program_week', week)
      .eq('program_days.program_id', programId);

    if (error) throw mapError(error, 'Unable to load skipped days.');
    return data.map((row) => row.program_day_id);
  },

  async skipDay(dayId: string, week: number): Promise<void> {
    const { error } = await supabase
      .from('program_day_skips')
      .insert({ program_day_id: dayId, program_week: week });

    // 23505: already skipped (e.g. on another device). That's the goal anyway.
    if (error && error.code !== '23505') throw mapError(error, 'Unable to skip the day. Try again.');
  },

  /** Marks the active program completed. */
  async finishProgram(id: string): Promise<void> {
    const { error } = await supabase
      .from('programs')
      .update({ status: 'completed' })
      .eq('id', id)
      .select('id')
      .single();

    if (error) throw mapError(error, 'Unable to finish the program. Try again.');
  },
};
