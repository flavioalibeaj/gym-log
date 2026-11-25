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
  jest.spyOn(authService, 'isAuthCallbackUrl').mockReturnValue(false);
}
