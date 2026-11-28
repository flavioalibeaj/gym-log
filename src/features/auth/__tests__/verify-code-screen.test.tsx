import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import VerifyCodeScreen from '@/app/(auth)/verify-code';
import { authService, AuthServiceError } from '@/features/auth/api';

import {
  createTestSession,
  createWrapper,
  mockAuthProviderApi,
} from '@/features/auth/test-utils';

const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockReplace.mockReset();
  mockAuthProviderApi();
});

afterEach(() => {
  jest.useRealTimers();
});

async function renderScreen(params: Record<string, string>) {
  mockParams = params;
  await render(<VerifyCodeScreen />, { wrapper: createWrapper() });
}

describe('VerifyCodeScreen (sign-up)', () => {
  it('rejects a code that is not 6 digits without calling the API', async () => {
    const verify = jest.spyOn(authService, 'verifySignUpCode');
    await renderScreen({ email: 'a@b.co', type: 'signup' });

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify email' }));

    expect(await screen.findByText('Enter the 6-digit code from the email.')).toBeOnTheScreen();
    expect(verify).not.toHaveBeenCalled();
  });

  it('strips non-digits and verifies the code for the email', async () => {
    const verify = jest
      .spyOn(authService, 'verifySignUpCode')
      .mockResolvedValue(createTestSession());
    await renderScreen({ email: 'a@b.co', type: 'signup' });

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '12 34-56');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify email' }));

    await waitFor(() => expect(verify).toHaveBeenCalledWith('a@b.co', '123456'));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('shows a friendly message for a wrong or expired code', async () => {
    jest
      .spyOn(authService, 'verifySignUpCode')
      .mockRejectedValue(
        new AuthServiceError(
          'That code is wrong or has expired. Check it or request a new one.',
          'invalid_code'
        )
      );
    await renderScreen({ email: 'a@b.co', type: 'signup' });

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '000000');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify email' }));

    expect(
      await screen.findByText('That code is wrong or has expired. Check it or request a new one.')
    ).toBeOnTheScreen();
  });

  it('lets unverified users resend right away when no code was just sent', async () => {
    const resend = jest.spyOn(authService, 'resendSignUpCode').mockResolvedValue();
    await renderScreen({ email: 'a@b.co', type: 'signup' });

    await fireEvent.press(screen.getByRole('button', { name: 'Resend code' }));

    await waitFor(() => expect(resend).toHaveBeenCalledWith('a@b.co'));
    expect(await screen.findByText('A new code is on its way.')).toBeOnTheScreen();
    expect(screen.getByText('Resend code in 60s')).toBeOnTheScreen();
  });

  it('disables resend during the cooldown after a code was sent', async () => {
    jest.useFakeTimers();
    const resend = jest.spyOn(authService, 'resendSignUpCode').mockResolvedValue();
    await renderScreen({ email: 'a@b.co', type: 'signup', sent: '1' });

    expect(screen.getByText('Resend code in 60s')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Resend code' }));
    expect(resend).not.toHaveBeenCalled();

    await act(() => {
      jest.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('Resend code')).toBeOnTheScreen();
  });

  it('shows a fallback when the route params are invalid', async () => {
    await renderScreen({ email: 'not-an-email', type: 'signup' });

    expect(await screen.findByRole('button', { name: 'Back to sign in' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('6-digit code')).toBeNull();
  });
});

describe('VerifyCodeScreen (recovery)', () => {
  it('verifies the recovery code and opens the new password screen', async () => {
    const verify = jest
      .spyOn(authService, 'verifyRecoveryCode')
      .mockResolvedValue(createTestSession());
    await renderScreen({ email: 'a@b.co', type: 'recovery', sent: '1' });

    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '654321');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/reset-password'));
    expect(verify).toHaveBeenCalledWith('a@b.co', '654321');
  });

  it('resends the recovery code through the password reset request', async () => {
    const request = jest.spyOn(authService, 'requestPasswordReset').mockResolvedValue();
    await renderScreen({ email: 'a@b.co', type: 'recovery' });

    await fireEvent.press(screen.getByRole('button', { name: 'Resend code' }));

    await waitFor(() => expect(request).toHaveBeenCalledWith('a@b.co'));
  });
});
