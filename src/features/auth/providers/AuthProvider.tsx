import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Platform } from 'react-native';

import {
  authService,
  type AuthServiceError,
} from '@/features/auth/api';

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
  isHandlingAuthCallback: boolean;
  isAuthenticated: boolean;
  isPasswordRecovery: boolean;
  callbackError: AuthServiceError | null;
  clearCallbackError: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isHandlingAuthCallback, setIsHandlingAuthCallback] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [callbackError, setCallbackError] = useState<AuthServiceError | null>(null);

  const processAuthUrl = useCallback(async (url: string) => {
    if (!authService.isAuthCallbackUrl(url)) return;

    setIsHandlingAuthCallback(true);
    setCallbackError(null);

    try {
      const result = await authService.handleAuthCallback(url);
      setSession(result.session);
      const isRecovery = result.kind === 'recovery';
      setIsPasswordRecovery(isRecovery);
      writeRecoveryPending(isRecovery);
    } catch (error) {
      setCallbackError(authService.mapError(error, 'Unable to process the authentication link.'));
      setIsPasswordRecovery(readRecoveryPending());
    } finally {
      setIsHandlingAuthCallback(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const subscription = authService.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        writeRecoveryPending(true);
      } else if (event === 'SIGNED_IN') {
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
        // Covers explicit sign-out as well as expired/revoked sessions.
        queryClient.clear();
      }
    });

    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      void processAuthUrl(url);
    });

    async function restoreSession() {
      try {
        const initialUrl = await Linking.getInitialURL();

        if (initialUrl && authService.isAuthCallbackUrl(initialUrl)) {
          await processAuthUrl(initialUrl);
        } else {
          const restoredSession = await authService.getSession();
          if (isMounted) {
            setSession(restoredSession);
            setIsPasswordRecovery(Boolean(restoredSession) && readRecoveryPending());
          }
        }
      } catch (error) {
        if (isMounted) {
          setCallbackError(authService.mapError(error, 'Unable to restore the authentication session.'));
          setSession(null);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void restoreSession();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      linkingSubscription.remove();
    };
  }, [processAuthUrl, queryClient]);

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
      isHandlingAuthCallback,
      isAuthenticated: session !== null,
      isPasswordRecovery,
      callbackError,
      clearCallbackError: () => setCallbackError(null),
      signIn: async (email, password) => {
        setCallbackError(null);
        await authService.signIn(email, password);
      },
      signUp: async (email, password) => {
        setCallbackError(null);
        const result = await authService.signUp(email, password);
        return {
          requiresEmailConfirmation: result.requiresEmailConfirmation,
          email: email.trim(),
        };
      },
      signOut: async () => {
        await authService.signOut();
        queryClient.clear();
        setSession(null);
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
        setCallbackError(null);
      },
      requestPasswordReset: async (email) => {
        await authService.requestPasswordReset(email);
      },
      resendVerification: async (email) => {
        await authService.resendVerification(email);
      },
      updatePassword: async (password) => {
        await authService.updatePassword(password);
        setIsPasswordRecovery(false);
        writeRecoveryPending(false);
        setCallbackError(null);
      },
    }),
    [callbackError, isHandlingAuthCallback, isLoading, isPasswordRecovery, queryClient, session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
