import type { PostgrestError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database.types';

/** The workout settings the app reads (SPEC 3.2). Editing them arrives in phase 8. */
export type Profile = Pick<
  Tables<'profiles'>,
  | 'unit'
  | 'default_rest_seconds'
  | 'weight_step'
  | 'show_rir'
  | 'show_set_type'
  | 'keep_awake'
  | 'timer_alert'
>;

/** SPEC 3.2 defaults, used until the profile has loaded (or if it can't load offline). */
export const DEFAULT_PROFILE: Profile = {
  unit: 'kg',
  default_rest_seconds: 90,
  weight_step: 2.5,
  show_rir: false,
  show_set_type: false,
  keep_awake: true,
  timer_alert: 'both',
};

export class ProfileServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProfileServiceError';
  }
}

const PROFILE_COLUMNS =
  'unit, default_rest_seconds, weight_step, show_rir, show_set_type, keep_awake, timer_alert';

function mapError(error: PostgrestError, fallback: string) {
  if (__DEV__) console.warn(`[profile] ${fallback}`, { code: error.code, message: error.message });
  return new ProfileServiceError(fallback);
}

export const profileService = {
  /** The signed-in user's profile (RLS returns only their own row). */
  async getProfile(): Promise<Profile> {
    const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).single();

    if (error) throw mapError(error, 'Unable to load your settings.');
    return data;
  },
};
