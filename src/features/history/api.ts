import type { TrackingType } from '@/features/exercises/schemas';
import { mapError, type ProgramSummary } from '@/features/programs/api';
import type { SetType } from '@/features/workout/schemas';
import type { SetValues } from '@/features/workout/format';
import { supabase } from '@/lib/supabase';

/** A logged set. The server only stores completed sets. */
export type HistorySet = SetValues & {
  id: string;
  setNumber: number;
  rir: number | null;
  setType: SetType | null;
  note: string | null;
};

export type HistoryExercise = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
  status: 'done' | 'skipped';
  swappedFromExerciseId: string | null;
  /** Null when it's only known on the device; the screen looks it up. */
  swappedFromName: string | null;
  plannedSets: number | null;
  repMin: number | null;
  repMax: number | null;
  sets: HistorySet[];
};

/** One row of the workout history list. */
export type WorkoutListEntry = {
  id: string;
  programId: string | null;
  programName: string | null;
  dayName: string;
  programWeek: number | null;
  startedAt: string;
  endedAt: string | null;
  setCount: number;
  exerciseCount: number;
  skippedCount: number;
};

export type WorkoutDetail = WorkoutListEntry & { exercises: HistoryExercise[] };

export type ProgramHistoryEntry = Pick<
  ProgramSummary,
  'id' | 'name' | 'status' | 'start_date' | 'total_weeks' | 'created_at'
> & { workoutCount: number };

/** One completed session of an exercise. */
export type ExerciseSession = {
  /** The logged exercise's id: unique even if a workout had the exercise twice. */
  id: string;
  workoutId: string;
  startedAt: string;
  dayName: string;
  sets: HistorySet[];
};

export type WorkoutFilters = { programId: string | null };

export const WORKOUTS_PAGE_SIZE = 25;

// ---------------------------------------------------------------------------
// Columns and row mapping
// ---------------------------------------------------------------------------

const SET_COLUMNS =
  'id, set_number, weight_kg, reps, duration_seconds, distance_m, rir, set_type, note, failed_last_rep, reps_uncertain';

const LIST_COLUMNS =
  'id, program_id, day_name, program_week, started_at, ended_at, program:programs(name), workout_exercises(status, workout_sets(id))';

const DETAIL_COLUMNS = `id, program_id, day_name, program_week, started_at, ended_at, program:programs(name), workout_exercises(id, exercise_id, exercise_name, position, status, swapped_from_exercise_id, planned_sets, rep_min, rep_max, exercise:exercises!workout_exercises_exercise_id_fkey(tracking_type), swapped_from:exercises!workout_exercises_swapped_from_exercise_id_fkey(name), workout_sets(${SET_COLUMNS}))`;

type SetRow = {
  id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_m: number | null;
  rir: number | null;
  set_type: SetType | null;
  note: string | null;
  failed_last_rep: boolean;
  reps_uncertain: boolean;
};

function toHistorySet(row: SetRow): HistorySet {
  return {
    id: row.id,
    setNumber: row.set_number,
    weightKg: row.weight_kg,
    reps: row.reps,
    durationSeconds: row.duration_seconds,
    distanceM: row.distance_m,
    rir: row.rir,
    setType: row.set_type,
    note: row.note,
    failedLastRep: row.failed_last_rep,
    repsUncertain: row.reps_uncertain,
  };
}

const bySetNumber = (a: HistorySet, b: HistorySet) => a.setNumber - b.setNumber;

type ListRow = {
  id: string;
  program_id: string | null;
  day_name: string;
  program_week: number | null;
  started_at: string;
  ended_at: string | null;
  program: { name: string } | null;
  workout_exercises: { status: 'done' | 'skipped'; workout_sets: { id: string }[] }[];
};

function toListEntry(row: ListRow): WorkoutListEntry {
  const done = row.workout_exercises.filter((exercise) => exercise.status === 'done');
  return {
    id: row.id,
    programId: row.program_id,
    programName: row.program?.name ?? null,
    dayName: row.day_name,
    programWeek: row.program_week,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    setCount: done.reduce((count, exercise) => count + exercise.workout_sets.length, 0),
    exerciseCount: done.length,
    skippedCount: row.workout_exercises.length - done.length,
  };
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const historyService = {
  /** Completed workouts, newest first, one page at a time. */
  async listWorkouts(filters: WorkoutFilters, page: number): Promise<WorkoutListEntry[]> {
    let query = supabase.from('workouts').select(LIST_COLUMNS).eq('status', 'completed');
    if (filters.programId) query = query.eq('program_id', filters.programId);

    const from = page * WORKOUTS_PAGE_SIZE;
    const { data, error } = await query
      .order('started_at', { ascending: false })
      .order('id')
      .range(from, from + WORKOUTS_PAGE_SIZE - 1);

    if (error) throw mapError(error, 'Unable to load your workouts.');
    return data.map(toListEntry);
  },

  async getWorkout(id: string): Promise<WorkoutDetail | null> {
    const { data, error } = await supabase
      .from('workouts')
      .select(DETAIL_COLUMNS)
      .eq('id', id)
      .eq('status', 'completed')
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load this workout.');
    if (!data) return null;

    const exercises: HistoryExercise[] = data.workout_exercises
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((exercise) => ({
        id: exercise.id,
        exerciseId: exercise.exercise_id,
        exerciseName: exercise.exercise_name,
        // Every logged exercise is the user's own or premade, so it's readable.
        trackingType: exercise.exercise?.tracking_type ?? 'weight_reps',
        status: exercise.status,
        swappedFromExerciseId: exercise.swapped_from_exercise_id,
        swappedFromName: exercise.swapped_from?.name ?? null,
        plannedSets: exercise.planned_sets,
        repMin: exercise.rep_min,
        repMax: exercise.rep_max,
        sets: exercise.workout_sets.map(toHistorySet).sort(bySetNumber),
      }));

    return {
      ...toListEntry({
        ...data,
        workout_exercises: data.workout_exercises.map((exercise) => ({
          status: exercise.status,
          workout_sets: exercise.workout_sets,
        })),
      }),
      exercises,
    };
  },

  /** Every program (active, saved, completed) with its number of completed workouts. */
  async listPrograms(): Promise<ProgramHistoryEntry[]> {
    const { data, error } = await supabase
      .from('programs')
      .select('id, name, status, start_date, total_weeks, created_at, workouts(count)')
      .eq('workouts.status', 'completed')
      .order('created_at', { ascending: false });

    if (error) throw mapError(error, 'Unable to load your programs.');
    return data.map(({ workouts, ...program }) => ({
      ...program,
      workoutCount: workouts[0]?.count ?? 0,
    }));
  },

  /** Every completed session of an exercise, newest first. */
  async getExerciseHistory(exerciseId: string): Promise<ExerciseSession[]> {
    const { data, error } = await supabase
      .from('workout_exercises')
      .select(`id, workout:workouts!inner(id, started_at, day_name), workout_sets(${SET_COLUMNS})`)
      .eq('exercise_id', exerciseId)
      .eq('status', 'done')
      .eq('workout.status', 'completed');

    if (error) throw mapError(error, 'Unable to load the history of this exercise.');
    return data
      .map((row) => ({
        id: row.id,
        workoutId: row.workout.id,
        startedAt: row.workout.started_at,
        dayName: row.workout.day_name,
        sets: row.workout_sets.map(toHistorySet).sort(bySetNumber),
      }))
      .filter((session) => session.sets.length > 0)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  },
};
