import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';

import ForgotPasswordScreen from '@/app/(auth)/forgot-password';
import ResetPasswordScreen from '@/app/(auth)/reset-password';
import { authService, AuthServiceError } from '@/features/auth/api';
import { useAuth } from '@/features/auth/hooks/useAuth';

import {
  createTestSession,
  createWrapper,
  mockAuthProviderApi,
} from '@/features/auth/test-utils';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
  mockAuthProviderApi();
});

describe('ForgotPasswordScreen', () => {
  it('sends a code and opens the code screen for any valid email', async () => {
    const request = jest.spyOn(authService, 'requestPasswordReset').mockResolvedValue();
    await render(<ForgotPasswordScreen />, { wrapper: createWrapper() });

    await fireEvent.changeText(screen.getByLabelText('Email'), ' a@b.co ');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/verify-code',
        params: { email: 'a@b.co', type: 'recovery', sent: '1' },
      })
    );
    expect(request).toHaveBeenCalledWith('a@b.co');
  });

  it('shows rate limit errors and stays on the screen', async () => {
    jest
      .spyOn(authService, 'requestPasswordReset')
      .mockRejectedValue(
        new AuthServiceError('Too many requests. Wait a moment and try again.', 'rate_limited')
      );
    await render(<ForgotPasswordScreen />, { wrapper: createWrapper() });

    await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    expect(
      await screen.findByText('Too many requests. Wait a moment and try again.')
    ).toBeOnTheScreen();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('AuthProvider recovery mode', () => {
  it('enters recovery mode when the recovery code is verified', async () => {
    jest.spyOn(authService, 'verifyRecoveryCode').mockResolvedValue(createTestSession());
    const { result } = await renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(() => result.current.verifyRecoveryCode('a@b.co', '123456'));

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.isPasswordRecovery).toBe(true);
  });

  it('leaves recovery mode when the code is rejected', async () => {
    const failure = new AuthServiceError('Wrong code', 'invalid_code');
    jest.spyOn(authService, 'verifyRecoveryCode').mockRejectedValue(failure);
    const { result } = await renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await expect(result.current.verifyRecoveryCode('a@b.co', '000000')).rejects.toBe(failure);
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.isPasswordRecovery).toBe(false);
  });

  it('stays in recovery mode on SIGNED_IN events until a new password is set', async () => {
    let emit: (event: AuthChangeEvent, session: Session | null) => void = () => {};
    jest.spyOn(authService, 'onAuthStateChange').mockImplementation((callback) => {
      emit = callback;
      return { id: 'test', callback: jest.fn(), unsubscribe: jest.fn() };
    });
    jest.spyOn(authService, 'verifyRecoveryCode').mockResolvedValue(createTestSession());
    jest
      .spyOn(authService, 'updatePassword')
      .mockResolvedValue({ user: createTestSession().user });
    const { result } = await renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(() => result.current.verifyRecoveryCode('a@b.co', '123456'));
    await act(() => emit('SIGNED_IN', createTestSession()));
    expect(result.current.isPasswordRecovery).toBe(true);

    await act(() => result.current.updatePassword('newPassword1'));
    expect(result.current.isPasswordRecovery).toBe(false);
    expect(result.current.isAuthenticated).toBe(true);
  });
});

describe('ResetPasswordScreen', () => {
  it('asks for a code first when not in recovery mode', async () => {
    await render(<ResetPasswordScreen />, { wrapper: createWrapper() });

    expect(await screen.findByRole('button', { name: 'Send me a code' })).toBeOnTheScreen();
  });

  it('shows a field error when the new password matches the old one', async () => {
    let emit: (event: AuthChangeEvent, session: Session | null) => void = () => {};
    jest.spyOn(authService, 'onAuthStateChange').mockImplementation((callback) => {
      emit = callback;
      return { id: 'test', callback: jest.fn(), unsubscribe: jest.fn() };
    });
    jest
      .spyOn(authService, 'updatePassword')
      .mockRejectedValue(
        new AuthServiceError(
          'Choose a password that is different from your current one.',
          'same_password'
        )
      );
    await render(<ResetPasswordScreen />, { wrapper: createWrapper() });
    await act(() => emit('PASSWORD_RECOVERY', createTestSession()));

    await fireEvent.changeText(await screen.findByLabelText('New password'), 'samePass1');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), 'samePass1');
    await fireEvent.press(screen.getByRole('button', { name: 'Update password' }));

    expect(
      await screen.findByText('Choose a password that is different from your current one.')
    ).toBeOnTheScreen();
  });
});
