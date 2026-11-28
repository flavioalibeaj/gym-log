import { useMutation } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/hooks/useAuth';

// Auth state (session, recovery flow) lives in AuthProvider because it is driven by
// Supabase auth events, not by fetches. These hooks give auth actions the same
// mutation API (isPending / error / isSuccess) as every other server write.

type Credentials = { email: string; password: string };
type EmailCode = { email: string; code: string };

export function useSignIn() {
  const { signIn } = useAuth();
  return useMutation({
    mutationFn: ({ email, password }: Credentials) => signIn(email, password),
  });
}

export function useSignUp() {
  const { signUp } = useAuth();
  return useMutation({
    mutationFn: ({ email, password }: Credentials) => signUp(email, password),
  });
}

export function useVerifySignUpCode() {
  const { verifySignUpCode } = useAuth();
  return useMutation({
    mutationFn: ({ email, code }: EmailCode) => verifySignUpCode(email, code),
  });
}

export function useResendSignUpCode() {
  const { resendSignUpCode } = useAuth();
  return useMutation({
    mutationFn: (email: string) => resendSignUpCode(email),
  });
}

export function useSignOut() {
  const { signOut } = useAuth();
  return useMutation({
    mutationFn: () => signOut(),
  });
}

export function useRequestPasswordReset() {
  const { requestPasswordReset } = useAuth();
  return useMutation({
    mutationFn: (email: string) => requestPasswordReset(email),
  });
}

export function useVerifyRecoveryCode() {
  const { verifyRecoveryCode } = useAuth();
  return useMutation({
    mutationFn: ({ email, code }: EmailCode) => verifyRecoveryCode(email, code),
  });
}

export function useUpdatePassword() {
  const { updatePassword } = useAuth();
  return useMutation({
    mutationFn: (password: string) => updatePassword(password),
  });
}
