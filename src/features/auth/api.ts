import type { AuthChangeEvent, AuthError, Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

export type AuthServiceErrorCode =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'email_in_use'
  | 'email_not_authorized'
  | 'weak_password'
  | 'same_password'
  | 'invalid_code'
  | 'rate_limited'
  | 'network_error'
  | 'session_missing'
  | 'unexpected';

export class AuthServiceError extends Error {
  constructor(
    message: string,
    readonly code: AuthServiceErrorCode = 'unexpected'
  ) {
    super(message);
    this.name = 'AuthServiceError';
  }
}

function getErrorCode(error: AuthError | Error | null) {
  if (!error || !('code' in error)) return '';
  return String(error.code ?? '');
}

function mapAuthError(error: AuthError | Error | null, fallback: string): AuthServiceError {
  if (error instanceof AuthServiceError) return error;

  const code = getErrorCode(error);
  const message = error?.message.toLowerCase() ?? '';

  if (code === 'invalid_credentials') {
    return new AuthServiceError('The email or password is incorrect.', 'invalid_credentials');
  }
  if (code === 'email_not_confirmed') {
    return new AuthServiceError('Verify your email before signing in.', 'email_not_confirmed');
  }
  if (code === 'user_already_exists' || code === 'email_exists') {
    return new AuthServiceError('Unable to create an account with those details.', 'email_in_use');
  }
  if (code === 'email_address_not_authorized') {
    return new AuthServiceError(
      "We couldn't send an email to that address right now. Try again later.",
      'email_not_authorized'
    );
  }
  if (code === 'weak_password') {
    return new AuthServiceError('Choose a stronger password and try again.', 'weak_password');
  }
  if (code === 'same_password') {
    return new AuthServiceError(
      'Choose a password that is different from your current one.',
      'same_password'
    );
  }
  if (code.includes('rate_limit') || message.includes('rate limit')) {
    return new AuthServiceError('Too many requests. Wait a moment and try again.', 'rate_limited');
  }
  if (
    code === 'otp_expired' ||
    code === 'otp_disabled' ||
    message.includes('token has expired') ||
    message.includes('invalid token')
  ) {
    return new AuthServiceError(
      'That code is wrong or has expired. Check it or request a new one.',
      'invalid_code'
    );
  }
  if (code === 'session_not_found' || code === 'session_expired') {
    return new AuthServiceError('Your session has ended. Start again.', 'session_missing');
  }
  if (message.includes('network') || message.includes('fetch')) {
    return new AuthServiceError('Unable to connect. Check your network and try again.', 'network_error');
  }

  return new AuthServiceError(fallback);
}

async function verifyEmailCode(
  email: string,
  token: string,
  type: 'email' | 'recovery',
  fallback: string
) {
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type,
  });

  if (error) throw mapAuthError(error, fallback);
  if (!data.session) {
    throw new AuthServiceError(
      'That code is wrong or has expired. Check it or request a new one.',
      'invalid_code'
    );
  }

  return data.session;
}

export const authService = {
  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(callback);
    return subscription;
  },

  startAutoRefresh() {
    void supabase.auth.startAutoRefresh();
  },

  stopAutoRefresh() {
    void supabase.auth.stopAutoRefresh();
  },

  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) throw mapAuthError(error, 'Unable to sign in. Try again.');
    return data;
  },

  /** Creates the account. Supabase emails a 6-digit code that `verifySignUpCode` checks. */
  async signUp(email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });

    if (error) throw mapAuthError(error, 'Unable to create the account. Try again.');

    return {
      ...data,
      requiresEmailConfirmation: data.session === null,
    };
  },

  async verifySignUpCode(email: string, token: string) {
    return verifyEmailCode(email, token, 'email', 'Unable to verify the code. Try again.');
  },

  async resendSignUpCode(email: string) {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
    });

    if (error) throw mapAuthError(error, 'Unable to send a new code. Try again.');
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw mapAuthError(error, 'Unable to sign out. Try again.');
  },

  /**
   * Forgets the session on this device only, without asking the server (whose
   * session may already be gone, e.g. after deleting the account). Never throws.
   */
  async signOutLocally() {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error && __DEV__) console.warn('[Auth] Local sign-out reported an error', error.name);
  },

  /** Emails a 6-digit recovery code if the account exists. Never reveals whether it does. */
  async requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) throw mapAuthError(error, 'Unable to send the code. Try again.');
  },

  async verifyRecoveryCode(email: string, token: string) {
    return verifyEmailCode(email, token, 'recovery', 'Unable to verify the code. Try again.');
  },

  async updatePassword(password: string) {
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error) throw mapAuthError(error, 'Unable to update the password. Try again.');
    return data;
  },

  mapError(error: unknown, fallback: string) {
    return mapAuthError(error instanceof Error ? error : null, fallback);
  },
};
