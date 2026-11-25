import { act, renderHook, waitFor } from '@testing-library/react-native';

import { authService, AuthServiceError } from '@/features/auth/api';
import { useSignIn, useSignOut, useSignUp } from '@/features/auth/queries';

import { createTestQueryClient, createWrapper, mockAuthProviderApi } from '@/features/auth/test-utils';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  createURL: jest.fn((path: string) => `gymlog://${path}`),
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockAuthProviderApi();
});

describe('useSignIn', () => {
  it('signs in with the given credentials', async () => {
    const signIn = jest
      .spyOn(authService, 'signIn')
      .mockResolvedValue({} as Awaited<ReturnType<typeof authService.signIn>>);

    const { result } = await renderHook(() => useSignIn(), { wrapper: createWrapper() });

    await act(() => result.current.mutateAsync({ email: 'a@b.co', password: 'secret123' }));

    expect(signIn).toHaveBeenCalledWith('a@b.co', 'secret123');
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('exposes the mapped auth error on failure', async () => {
    const failure = new AuthServiceError('The email or password is incorrect.', 'invalid_credentials');
    jest.spyOn(authService, 'signIn').mockRejectedValue(failure);

    const { result } = await renderHook(() => useSignIn(), { wrapper: createWrapper() });

    await act(() => result.current.mutate({ email: 'a@b.co', password: 'wrong' }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(failure);
  });
});

describe('useSignUp', () => {
  it('reports whether email confirmation is required', async () => {
    jest.spyOn(authService, 'signUp').mockResolvedValue({
      user: null,
      session: null,
      requiresEmailConfirmation: true,
    });

    const { result } = await renderHook(() => useSignUp(), { wrapper: createWrapper() });

    const outcome = await act(() =>
      result.current.mutateAsync({ email: '  new@user.co ', password: 'secret123' })
    );

    expect(outcome).toEqual({ requiresEmailConfirmation: true, email: 'new@user.co' });
  });
});

describe('useSignOut', () => {
  it('clears the query cache after signing out', async () => {
    jest.spyOn(authService, 'signOut').mockResolvedValue();
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['workouts'], [{ id: '1' }]);

    const { result } = await renderHook(() => useSignOut(), { wrapper: createWrapper(queryClient) });

    await act(() => result.current.mutateAsync());

    expect(queryClient.getQueryData(['workouts'])).toBeUndefined();
  });

  it('keeps cached data when sign-out fails', async () => {
    jest
      .spyOn(authService, 'signOut')
      .mockRejectedValue(new AuthServiceError('Unable to sign out. Try again.'));
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['workouts'], [{ id: '1' }]);

    const { result } = await renderHook(() => useSignOut(), { wrapper: createWrapper(queryClient) });

    await act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(queryClient.getQueryData(['workouts'])).toEqual([{ id: '1' }]);
  });
});
