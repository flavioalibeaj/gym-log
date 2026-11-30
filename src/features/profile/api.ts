import type { PostgrestError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database.types';

/** The settings stored in `profiles` (SPEC 3.2). */
export type Profile = Pick<
  Tables<'profiles'>,
  | 'unit'
  | 'default_rest_seconds'
  | 'weight_step'
  | 'show_rir'
  | 'show_set_type'
  | 'keep_awake'
  | 'timer_alert'
  | 'theme'
>;

export type ProfileUpdate = Partial<Profile>;

/** SPEC 3.2 defaults, used until the profile has loaded (or if it can't load offline). */
export const DEFAULT_PROFILE: Profile = {
  unit: 'kg',
  default_rest_seconds: 90,
  weight_step: 2.5,
  show_rir: false,
  show_set_type: false,
  keep_awake: true,
  timer_alert: 'both',
  theme: 'system',
};

export type ProfileServiceErrorCode = 'network_error' | 'unexpected';

export class ProfileServiceError extends Error {
  constructor(
    message: string,
    readonly code: ProfileServiceErrorCode = 'unexpected'
  ) {
    super(message);
    this.name = 'ProfileServiceError';
  }
}

const PROFILE_COLUMNS =
  'unit, default_rest_seconds, weight_step, show_rir, show_set_type, keep_awake, timer_alert, theme';

function mapError(error: PostgrestError, fallback: string) {
  if (__DEV__) console.warn(`[profile] ${fallback}`, { code: error.code, message: error.message });
  const message = error.message.toLowerCase();
  if (message.includes('network') || message.includes('fetch')) {
    return new ProfileServiceError(
      "You're offline. Check your connection and try again.",
      'network_error'
    );
  }
  return new ProfileServiceError(fallback);
}

export const profileService = {
  /** The signed-in user's profile (RLS returns only their own row). */
  async getProfile(): Promise<Profile> {
    const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).single();

    if (error) throw mapError(error, 'Unable to load your settings.');
    return data;
  },

  /** Saves changed settings and returns the whole profile as stored. */
  async updateProfile(userId: string, change: ProfileUpdate): Promise<Profile> {
    const { data, error } = await supabase
      .from('profiles')
      .update(change)
      .eq('id', userId)
      .select(PROFILE_COLUMNS)
      .single();

    if (error) throw mapError(error, 'Unable to save your settings. Try again.');
    return data;
  },
};
