import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import LoginScreen from '@/app/(auth)/login';
import { authService, AuthServiceError } from '@/features/auth/api';

import { createWrapper, mockAuthProviderApi } from '@/features/auth/test-utils';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  createURL: jest.fn((path: string) => `gymlog://${path}`),
}));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
  mockAuthProviderApi();
});

async function renderLogin() {
  await render(<LoginScreen />, { wrapper: createWrapper() });
  return screen.findByRole('button', { name: 'Sign in' });
}

async function fillCredentials(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText('Email'), email);
  await fireEvent.changeText(screen.getByLabelText('Password'), password);
}

describe('LoginScreen', () => {
  it('shows validation errors without calling the API', async () => {
    const signIn = jest.spyOn(authService, 'signIn');
    await fireEvent.press(await renderLogin());

    expect(await screen.findByText('Email is required.')).toBeOnTheScreen();
    expect(screen.getByText('Password is required.')).toBeOnTheScreen();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('shows a general error when the server rejects the credentials', async () => {
    jest
      .spyOn(authService, 'signIn')
      .mockRejectedValue(
        new AuthServiceError('The email or password is incorrect.', 'invalid_credentials')
      );
    const button = await renderLogin();

    await fillCredentials('a@b.co', 'wrong-password');
    await fireEvent.press(button);

    expect(await screen.findByText('The email or password is incorrect.')).toBeOnTheScreen();
  });

  it('sends unverified users to the verify email screen', async () => {
    jest
      .spyOn(authService, 'signIn')
      .mockRejectedValue(
        new AuthServiceError('Verify your email before signing in.', 'email_not_confirmed')
      );
    const button = await renderLogin();

    await fillCredentials('a@b.co', 'secret123');
    await fireEvent.press(button);

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/verify-email',
        params: { email: 'a@b.co' },
      })
    );
  });
});
