import type { Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';

import { authService } from '@/features/auth/api';
import { AuthProvider } from '@/features/auth/providers/AuthProvider';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

export function createWrapper(queryClient = createTestQueryClient()) {
  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
  };
}

/** Stubs the session/listener parts of the auth API that AuthProvider uses on mount. */
export function mockAuthProviderApi() {
  jest.spyOn(authService, 'getSession').mockResolvedValue(null);
  jest
    .spyOn(authService, 'onAuthStateChange')
    .mockReturnValue({ id: 'test', callback: jest.fn(), unsubscribe: jest.fn() });
  jest.spyOn(authService, 'startAutoRefresh').mockImplementation(() => {});
  jest.spyOn(authService, 'stopAutoRefresh').mockImplementation(() => {});
}

/** A minimal session for tests. Only the fields the app reads are filled in. */
export function createTestSession(email = 'a@b.co'): Session {
  return {
    access_token: 'test-access-token',
    refresh_token: 'test-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'user-1',
      email,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-01-01T00:00:00Z',
    },
  };
}
