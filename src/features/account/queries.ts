import { useMutation } from '@tanstack/react-query';

import { accountService, AccountServiceError } from '@/features/account/api';
import { clearLocalUserData } from '@/features/account/local-data';
import { useAuth } from '@/features/auth/hooks/useAuth';

// Account actions need the server, so they run even while offline and fail
// fast with "You're offline" instead of waiting (networkMode 'always').

function useSignedInEmail() {
  const { user } = useAuth();
  return () => {
    if (!user?.email) throw new AccountServiceError('Sign in again and try once more.');
    return user.email;
  };
}

export function useChangePassword() {
  const email = useSignedInEmail();
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      accountService.changePassword(email(), currentPassword, newPassword),
  });
}

export function useRequestEmailChange() {
  const email = useSignedInEmail();
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ newEmail, password }: { newEmail: string; password: string }) =>
      accountService.requestEmailChange(email(), password, newEmail),
  });
}

export function useResendEmailChangeCode() {
  return useMutation({
    networkMode: 'always',
    mutationFn: (newEmail: string) => accountService.resendEmailChangeCode(newEmail),
  });
}

/** On success Supabase emits USER_UPDATED, so the session (and its email) update by themselves. */
export function useVerifyEmailChange() {
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ newEmail, code }: { newEmail: string; code: string }) =>
      accountService.verifyEmailChange(newEmail, code),
  });
}

/**
 * Deletes the account on the server, then everything this device keeps for it,
 * and signs out. That clears the query cache and its saved copy, and the route
 * guard returns to the login screen.
 */
export function useDeleteAccount() {
  const { user, signOutLocally } = useAuth();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (password: string) => {
      if (!user) throw new AccountServiceError('Sign in again and try once more.');
      await accountService.deleteAccount(password);
      clearLocalUserData(user.id);
      await signOutLocally();
    },
  });
}
