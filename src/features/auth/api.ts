import type { AuthChangeEvent, AuthError, Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';

import { supabase } from '@/lib/supabase';

export type AuthServiceErrorCode =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'email_in_use'
  | 'weak_password'
  | 'rate_limited'
  | 'network_error'
  | 'invalid_link'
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

function mapAuthError(error: AuthError | Error | null, fallback: string): AuthServiceError {
  if (error instanceof AuthServiceError) return error;

  const code = 'code' in (error ?? {}) ? String((error as AuthError).code ?? '') : '';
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
  if (code === 'weak_password') {
    return new AuthServiceError('Choose a stronger password and try again.', 'weak_password');
  }
  if (code.includes('rate_limit') || message.includes('rate limit')) {
    return new AuthServiceError('Too many requests. Wait a moment and try again.', 'rate_limited');
  }
  if (code === 'otp_expired' || code === 'pkce_verifier_not_found' || code === 'flow_state_expired') {
    return new AuthServiceError('This authentication link is invalid or has expired.', 'invalid_link');
  }
  if (code === 'session_not_found') {
    return new AuthServiceError('This session is no longer valid. Request a new link.', 'session_missing');
  }
  if (message.includes('network') || message.includes('fetch')) {
    return new AuthServiceError('Unable to connect. Check your network and try again.', 'network_error');
  }

  return new AuthServiceError(fallback);
}

function getVerificationRedirectUrl() {
  return Linking.createURL('/verify-email');
}

function getRecoveryRedirectUrl() {
  return Linking.createURL('/reset-password');
}

function getUrlParams(url: string) {
  const parsedUrl = new URL(url);
  const params = new URLSearchParams(parsedUrl.search);
  const fragment = parsedUrl.hash.startsWith('#') ? parsedUrl.hash.slice(1) : parsedUrl.hash;

  for (const [key, value] of new URLSearchParams(fragment)) {
    if (!params.has(key)) params.set(key, value);
  }

  return params;
}

export type AuthCallbackResult = {
  session: Session;
  kind: 'recovery' | 'verification';
};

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

  async signUp(email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: getVerificationRedirectUrl(),
      },
    });

    if (error) throw mapAuthError(error, 'Unable to create the account. Try again.');

    return {
      ...data,
      requiresEmailConfirmation: data.session === null,
    };
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw mapAuthError(error, 'Unable to sign out. Try again.');
  },

  async requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getRecoveryRedirectUrl(),
    });

    if (error) throw mapAuthError(error, 'Unable to send the reset email. Try again.');
  },

  async resendVerification(email: string) {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: getVerificationRedirectUrl(),
      },
    });

    if (error) throw mapAuthError(error, 'Unable to resend the verification email.');
  },

  async updatePassword(password: string) {
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error) throw mapAuthError(error, 'Unable to update the password. Request a new link.');
    return data;
  },

  isAuthCallbackUrl(url: string) {
    try {
      const params = getUrlParams(url);
      return (
        params.has('code') ||
        params.has('access_token') ||
        params.has('error') ||
        params.has('error_code')
      );
    } catch {
      return false;
    }
  },

  async handleAuthCallback(url: string): Promise<AuthCallbackResult> {
    try {
      const params = getUrlParams(url);
      const callbackError = params.get('error_description') ?? params.get('error');

      if (callbackError) {
        throw new AuthServiceError('This authentication link is invalid or has expired.', 'invalid_link');
      }

      const type = params.get('type');
      const code = params.get('code');
      let session: Session | null = null;
      let redirectType: string | null = type;

      if (code) {
        const flowId = params.get('sb_flow_id') ?? undefined;
        const { data, error } = await supabase.auth.exchangeCodeForSession(
          code,
          flowId ? { flowId } : undefined
        );

        if (error) throw error;
        session = data.session;
        redirectType =
          (data as typeof data & { redirectType?: string | null }).redirectType ?? redirectType;
      } else {
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');

        if (!accessToken || !refreshToken) {
          throw new AuthServiceError('This authentication link is invalid.', 'invalid_link');
        }

        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) throw error;
        session = data.session;
      }

      if (!session) {
        throw new AuthServiceError('This authentication link did not create a valid session.', 'invalid_link');
      }

      return {
        session,
        kind: redirectType === 'recovery' ? 'recovery' : 'verification',
      };
    } catch (error) {
      throw mapAuthError(error as Error, 'Unable to use this authentication link.');
    }
  },

  mapError(error: unknown, fallback: string) {
    return mapAuthError(error instanceof Error ? error : null, fallback);
  },
};
