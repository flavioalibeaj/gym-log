import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Platform } from 'react-native';

import { authService } from '@/features/auth/api';

const RECOVERY_PENDING_KEY = 'gym-log.auth.recovery-pending';

function readRecoveryPending() {
  try {
    return globalThis.localStorage.getItem(RECOVERY_PENDING_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeRecoveryPending(isPending: boolean) {
  try {
    if (isPending) {
      globalThis.localStorage.setItem(RECOVERY_PENDING_KEY, 'true');
    } else {
      globalThis.localStorage.removeItem(RECOVERY_PENDING_KEY);
    }
  } catch {
    // Supabase remains the source of truth; a storage failure is surfaced by its session APIs.
  }
}

export type SignUpResult = {
  requiresEmailConfirmation: boolean;
  email: string;
};

export type AuthContextValue = {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** True between a verified recovery code and choosing a new password. */
  isPasswordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  verifySignUpCode: (email: string, token: string) => Promise<void>;
  resendSignUpCode: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Signs out on this device only (the account was deleted on the server). */
  signOutLocally: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  verifyRecoveryCode: (email: string, token: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    let isMounted = true;

    // SIGNED_IN also fires when a stored session is restored, so it must not end a
    // password recovery: only sign-out, a password sign-in or a new password do.
    const subscription = authService.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        writeRecoveryPending(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
        // Covers explicit sign-out as well as expired/revoked sessions.
        queryClient.clear();
      }
    });

    async function restoreSession() {
      try {
        const restoredSession = await authService.getSession();
        if (!isMounted) return;

        const isRecovery = Boolean(restoredSession) && readRecoveryPending();
        setSession(restoredSession);
        setIsPasswordRecovery(isRecovery);
        if (!isRecovery) writeRecoveryPending(false);
      } catch (error) {
        // An unreadable session means signed out; the user just signs in again.
        if (__DEV__) console.warn('[Auth] Unable to restore the session', error);
        if (isMounted) setSession(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void restoreSession();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    if (AppState.currentState === 'active') {
      authService.startAutoRefresh();
    } else {
      authService.stopAutoRefresh();
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        authService.startAutoRefresh();
      } else {
        authService.stopAutoRefresh();
      }
    });

    return () => {
      subscription.remove();
      authService.stopAutoRefresh();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isLoading,
      isAuthenticated: session !== null,
      isPasswordRecovery,
      signIn: async (email, password) => {
        await authService.signIn(email, password);
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
      },
      signUp: async (email, password) => {
        const result = await authService.signUp(email, password);
        return {
          requiresEmailConfirmation: result.requiresEmailConfirmation,
          email: email.trim(),
        };
      },
      verifySignUpCode: async (email, token) => {
        const nextSession = await authService.verifySignUpCode(email, token);
        setSession(nextSession);
      },
      resendSignUpCode: async (email) => {
        await authService.resendSignUpCode(email);
      },
      signOut: async () => {
        await authService.signOut();
        queryClient.clear();
        setSession(null);
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
      },
      signOutLocally: async () => {
        await authService.signOutLocally();
        queryClient.clear();
        setSession(null);
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
      },
      requestPasswordReset: async (email) => {
        await authService.requestPasswordReset(email);
      },
      verifyRecoveryCode: async (email, token) => {
        // Enter recovery mode before the session exists, so the route guard keeps the
        // user on the auth screens instead of briefly showing the app.
        setIsPasswordRecovery(true);
        writeRecoveryPending(true);
        try {
          const nextSession = await authService.verifyRecoveryCode(email, token);
          setSession(nextSession);
        } catch (error) {
          setIsPasswordRecovery(false);
          writeRecoveryPending(false);
          throw error;
        }
      },
      updatePassword: async (password) => {
        await authService.updatePassword(password);
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
      },
    }),
    [isLoading, isPasswordRecovery, queryClient, session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
