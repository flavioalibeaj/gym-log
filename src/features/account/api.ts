import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { authService } from '@/features/auth/api';
import { supabase } from '@/lib/supabase';

export type AccountServiceErrorCode =
  | 'wrong_password'
  | 'same_password'
  | 'weak_password'
  | 'same_email'
  | 'email_unavailable'
  | 'invalid_code'
  | 'rate_limited'
  | 'network_error'
  | 'unexpected';

export class AccountServiceError extends Error {
  constructor(
    message: string,
    readonly code: AccountServiceErrorCode = 'unexpected'
  ) {
    super(message);
    this.name = 'AccountServiceError';
  }
}

const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";
const WRONG_PASSWORD = 'That password is incorrect.';

/** Maps an auth error to the account error codes the forms understand. */
function fromAuthError(error: unknown, fallback: string): AccountServiceError {
  const mapped = authService.mapError(error, fallback);
  switch (mapped.code) {
    case 'invalid_credentials':
      return new AccountServiceError(WRONG_PASSWORD, 'wrong_password');
    case 'same_password':
    case 'weak_password':
    case 'invalid_code':
    case 'rate_limited':
      return new AccountServiceError(mapped.message, mapped.code);
    case 'email_in_use':
      return new AccountServiceError(
        "That email can't be used. Try another one.",
        'email_unavailable'
      );
    case 'network_error':
      return new AccountServiceError(OFFLINE_MESSAGE, 'network_error');
    default:
      return new AccountServiceError(fallback);
  }
}

/** Re-authentication: signing in again proves the user knows the current password. */
async function verifyPassword(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw fromAuthError(error, 'Unable to check your password. Try again.');
}

/** Reads the `{ error }` code the delete-account function returns. */
async function functionErrorCode(error: FunctionsHttpError): Promise<string | null> {
  try {
    const body: unknown = await (error.context as Response).json();
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // Not JSON (e.g. the platform rejected the request): fall through.
  }
  return null;
}

export const accountService = {
  /** Checks the current password, then sets the new one. */
  async changePassword(email: string, currentPassword: string, newPassword: string) {
    await verifyPassword(email, currentPassword);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw fromAuthError(error, 'Unable to change the password. Try again.');
  },

  /**
   * Checks the password, then asks Supabase to email a 6-digit code to the new
   * address. The email only changes once that code is entered.
   */
  async requestEmailChange(currentEmail: string, password: string, newEmail: string) {
    const next = newEmail.trim();
    if (next.toLowerCase() === currentEmail.trim().toLowerCase()) {
      throw new AccountServiceError('That is already your email.', 'same_email');
    }
    await verifyPassword(currentEmail, password);
    const { error } = await supabase.auth.updateUser({ email: next });
    if (error) throw fromAuthError(error, 'Unable to change the email. Try again.');
  },

  async resendEmailChangeCode(newEmail: string) {
    const { error } = await supabase.auth.resend({ type: 'email_change', email: newEmail.trim() });
    if (error) throw fromAuthError(error, 'Unable to send a new code. Try again.');
  },

  async verifyEmailChange(newEmail: string, code: string) {
    const { error } = await supabase.auth.verifyOtp({
      email: newEmail.trim(),
      token: code.trim(),
      type: 'email_change',
    });
    if (error) throw fromAuthError(error, 'Unable to verify the code. Try again.');
  },

  /**
   * Permanently deletes the account and all its data (SPEC 3.3). The
   * `delete-account` Edge Function checks the password again on the server.
   */
  async deleteAccount(password: string) {
    const { error } = await supabase.functions.invoke('delete-account', { body: { password } });
    if (!error) return;

    if (error instanceof FunctionsFetchError) {
      throw new AccountServiceError(OFFLINE_MESSAGE, 'network_error');
    }
    if (error instanceof FunctionsHttpError) {
      const code = await functionErrorCode(error);
      if (code === 'invalid_password') {
        throw new AccountServiceError(WRONG_PASSWORD, 'wrong_password');
      }
    }
    if (__DEV__) console.warn('[account] delete-account failed', { name: error.name });
    throw new AccountServiceError("Your account couldn't be deleted. Try again.");
  },
};
