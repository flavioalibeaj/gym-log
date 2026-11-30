import type { PostgrestError } from '@supabase/supabase-js';

import type { Equipment, TrackingType } from '@/features/exercises/schemas';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database.types';

export type MuscleGroup = Pick<Tables<'muscle_groups'>, 'id' | 'slug' | 'name' | 'sort_order'>;

export type Exercise = Pick<
  Tables<'exercises'>,
  'id' | 'user_id' | 'name' | 'muscle_group_id' | 'equipment' | 'tracking_type' | 'archived_at'
>;

export type ExerciseInput = {
  name: string;
  muscleGroupId: string;
  equipment: Equipment | null;
  trackingType: TrackingType;
};

export type RecentlyUsedExercise = { exerciseId: string; lastUsedAt: string };

export type DeleteExerciseResult = 'deleted' | 'archived';

export type ExercisesServiceErrorCode =
  | 'duplicate_name'
  | 'tracking_type_locked'
  | 'not_found'
  | 'network_error'
  | 'unexpected';

export class ExercisesServiceError extends Error {
  constructor(
    message: string,
    readonly code: ExercisesServiceErrorCode = 'unexpected'
  ) {
    super(message);
    this.name = 'ExercisesServiceError';
  }
}

const MUSCLE_GROUP_COLUMNS = 'id, slug, name, sort_order';
const EXERCISE_COLUMNS = 'id, user_id, name, muscle_group_id, equipment, tracking_type, archived_at';

function mapError(error: PostgrestError, fallback: string): ExercisesServiceError {
  // Development only. `details` is left out on purpose: for constraint errors
  // it can contain row values (user id, exercise name).
  if (__DEV__) {
    console.warn(`[exercises] ${fallback}`, {
      code: error.code,
      message: error.message,
      hint: error.hint,
    });
  }

  // 23505: exercises_owner_name_key (one active name per owner).
  if (error.code === '23505') {
    return new ExercisesServiceError('You already have an exercise with this name.', 'duplicate_name');
  }
  // GL001: raised by the exercises_lock_tracking_type trigger.
  if (error.code === 'GL001') {
    return new ExercisesServiceError(
      "You've already logged this exercise, so what you track can't change.",
      'tracking_type_locked'
    );
  }
  // P0002: raised by delete_custom_exercise. PGRST116: .single() matched no row
  // (missing, or not the caller's, since RLS hides it).
  if (error.code === 'P0002' || error.code === 'PGRST116') {
    return new ExercisesServiceError("That exercise doesn't exist anymore.", 'not_found');
  }
  const message = error.message.toLowerCase();
  if (message.includes('network') || message.includes('fetch')) {
    return new ExercisesServiceError(
      'Unable to connect. Check your network and try again.',
      'network_error'
    );
  }
  return new ExercisesServiceError(fallback);
}

function toRow(input: ExerciseInput) {
  return {
    name: input.name.trim(),
    muscle_group_id: input.muscleGroupId,
    equipment: input.equipment,
    tracking_type: input.trackingType,
  };
}

export const exercisesService = {
  async listMuscleGroups(): Promise<MuscleGroup[]> {
    const { data, error } = await supabase
      .from('muscle_groups')
      .select(MUSCLE_GROUP_COLUMNS)
      .order('sort_order');

    if (error) throw mapError(error, 'Unable to load muscle groups.');
    return data;
  },

  /** Premade plus the user's own exercises (RLS), without archived ones. */
  async listExercises(): Promise<Exercise[]> {
    const { data, error } = await supabase
      .from('exercises')
      .select(EXERCISE_COLUMNS)
      .is('archived_at', null)
      .order('name');

    if (error) throw mapError(error, 'Unable to load exercises.');
    return data;
  },

  /** Archived exercises are returned too, so links from history keep working. */
  async getExercise(id: string): Promise<Exercise | null> {
    const { data, error } = await supabase
      .from('exercises')
      .select(EXERCISE_COLUMNS)
      .eq('id', id)
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load the exercise.');
    return data;
  },

  async createExercise(input: ExerciseInput): Promise<Exercise> {
    const { data, error } = await supabase
      .from('exercises')
      .insert(toRow(input))
      .select(EXERCISE_COLUMNS)
      .single();

    if (error) throw mapError(error, 'Unable to create the exercise. Try again.');
    return data;
  },

  async updateExercise(id: string, input: ExerciseInput): Promise<Exercise> {
    const { data, error } = await supabase
      .from('exercises')
      .update(toRow(input))
      .eq('id', id)
      .select(EXERCISE_COLUMNS)
      .single();

    if (error) throw mapError(error, 'Unable to save the exercise. Try again.');
    return data;
  },

  /** Whether a split, program or logged workout on the server uses the custom exercise. */
  async isInUse(id: string): Promise<boolean> {
    const { data, error } = await supabase.rpc('custom_exercise_in_use', { p_exercise_id: id });

    if (error) throw mapError(error, 'Unable to check whether this exercise is used.');
    return data;
  },

  /** The user's archived custom exercises, by name. */
  async listArchivedExercises(): Promise<Exercise[]> {
    const { data, error } = await supabase
      .from('exercises')
      .select(EXERCISE_COLUMNS)
      .not('user_id', 'is', null)
      .not('archived_at', 'is', null)
      .order('name');

    if (error) throw mapError(error, 'Unable to load your archived exercises.');
    return data;
  },

  /** Hides a custom exercise from the library. History and programs keep showing it. */
  async archiveExercise(id: string): Promise<Exercise> {
    const { data, error } = await supabase
      .from('exercises')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', id)
      .not('user_id', 'is', null)
      .select(EXERCISE_COLUMNS)
      .single();

    if (error) throw mapError(error, 'Unable to archive the exercise. Try again.');
    return data;
  },

  /**
   * Brings an archived exercise back to the library. Fails with
   * `duplicate_name` when another active exercise has its name.
   */
  async restoreExercise(id: string): Promise<Exercise> {
    const { data, error } = await supabase
      .from('exercises')
      .update({ archived_at: null })
      .eq('id', id)
      .not('user_id', 'is', null)
      .select(EXERCISE_COLUMNS)
      .single();

    if (error) throw mapError(error, 'Unable to restore the exercise. Try again.');
    return data;
  },

  /** Deletes an unused custom exercise, or archives it if anything references it. */
  async deleteExercise(id: string): Promise<DeleteExerciseResult> {
    const { data, error } = await supabase.rpc('delete_custom_exercise', { p_exercise_id: id });

    if (error) throw mapError(error, 'Unable to delete the exercise. Try again.');
    return data === 'archived' ? 'archived' : 'deleted';
  },

  async listRecentlyUsed(limit = 10): Promise<RecentlyUsedExercise[]> {
    const { data, error } = await supabase.rpc('recent_exercises', { p_limit: limit });

    if (error) throw mapError(error, 'Unable to load recent exercises.');
    return data.map((row) => ({ exerciseId: row.exercise_id, lastUsedAt: row.last_used_at }));
  },

  async getNote(exerciseId: string): Promise<string | null> {
    const { data, error } = await supabase
      .from('exercise_notes')
      .select('note')
      .eq('exercise_id', exerciseId)
      .maybeSingle();

    if (error) throw mapError(error, 'Unable to load your note.');
    return data?.note ?? null;
  },

  /** All of the user's notes, by exercise id. The workout screen shows them offline. */
  async listNotes(): Promise<Record<string, string>> {
    const { data, error } = await supabase.from('exercise_notes').select('exercise_id, note');

    if (error) throw mapError(error, 'Unable to load your notes.');
    return Object.fromEntries(data.map((row) => [row.exercise_id, row.note]));
  },

  /** Saves the user's note. An empty note removes it. Returns the stored note. */
  async saveNote(userId: string, exerciseId: string, note: string): Promise<string | null> {
    const trimmed = note.trim();

    if (!trimmed) {
      const { error } = await supabase
        .from('exercise_notes')
        .delete()
        .eq('user_id', userId)
        .eq('exercise_id', exerciseId);

      if (error) throw mapError(error, 'Unable to save your note. Try again.');
      return null;
    }

    const { data, error } = await supabase
      .from('exercise_notes')
      .upsert(
        { user_id: userId, exercise_id: exerciseId, note: trimmed },
        { onConflict: 'user_id,exercise_id' }
      )
      .select('note')
      .single();

    if (error) throw mapError(error, 'Unable to save your note. Try again.');
    return data.note;
  },
};
