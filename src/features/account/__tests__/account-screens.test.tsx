import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { AccountServiceError } from '@/features/account/api';
import { AccountScreen } from '@/features/account/components/AccountScreen';
import { ChangeEmailForm } from '@/features/account/components/ChangeEmailForm';
import { ChangePasswordForm } from '@/features/account/components/ChangePasswordForm';
import { DeleteAccountForm } from '@/features/account/components/DeleteAccountForm';
import {
  createWrapper,
  mockAccountApi,
  pressAlertButton,
  spyOnAlert,
  TEST_EMAIL,
} from '@/features/account/test-utils';
import { endWorkout } from '@/features/workout/session';
import { workoutStore } from '@/features/workout/store';
import { resetWorkoutStore, testWorkout } from '@/features/workout/test-utils';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: (...args: unknown[]) => mockBack(...args),
  },
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
  mockBack.mockReset();
  resetWorkoutStore();
});

describe('AccountScreen', () => {
  it('shows the email and links to the account actions', async () => {
    mockAccountApi();
    await render(<AccountScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText(TEST_EMAIL)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Change password' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/change-password');
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/delete-account');
  });

  it('logs out straight away when nothing is waiting on this phone', async () => {
    const mocks = mockAccountApi();
    await render(<AccountScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalled());
  });

  it('warns before logging out with workouts that have not synced', async () => {
    const alert = spyOnAlert();
    const mocks = mockAccountApi();
    resetWorkoutStore([endWorkout(testWorkout(), '2026-12-07T18:00:00.000Z')]);
    await render(<AccountScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Log out' }));
    expect(alert).toHaveBeenCalledWith(
      'Log out?',
      '1 workout not synced yet. It stays on this phone and continues when you sign in again.',
      expect.any(Array)
    );
    expect(mocks.signOut).not.toHaveBeenCalled();

    pressAlertButton(alert, 'Log out');
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalled());
  });
});

describe('ChangePasswordForm', () => {
  async function fill(current: string, next: string, confirm = next) {
    await fireEvent.changeText(await screen.findByLabelText('Current password'), current);
    await fireEvent.changeText(screen.getByLabelText('New password'), next);
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), confirm);
    await fireEvent.press(screen.getByRole('button', { name: 'Change password' }));
  }

  it('validates without calling the API', async () => {
    const mocks = mockAccountApi();
    await render(<ChangePasswordForm />, { wrapper: createWrapper() });

    await fill('oldpass1', 'short', 'other');
    expect(await screen.findByText('Password must be at least 8 characters.')).toBeOnTheScreen();
    expect(screen.getByText('Passwords do not match.')).toBeOnTheScreen();

    await fill('samepass1', 'samepass1');
    expect(
      await screen.findByText('Choose a password that is different from your current one.')
    ).toBeOnTheScreen();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it('changes the password and goes back', async () => {
    const alert = spyOnAlert();
    const mocks = mockAccountApi();
    await render(<ChangePasswordForm />, { wrapper: createWrapper() });

    await fill('oldpass1', 'newpass12');
    await waitFor(() =>
      expect(mocks.changePassword).toHaveBeenCalledWith(TEST_EMAIL, 'oldpass1', 'newpass12')
    );
    expect(alert).toHaveBeenCalledWith('Password changed', expect.any(String));
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows a wrong current password under its field', async () => {
    const mocks = mockAccountApi();
    mocks.changePassword.mockRejectedValue(
      new AccountServiceError('That password is incorrect.', 'wrong_password')
    );
    await render(<ChangePasswordForm />, { wrapper: createWrapper() });

    await fill('wrongpass1', 'newpass12');
    expect(await screen.findByText('That password is incorrect.')).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('ChangeEmailForm', () => {
  it('sends a code to the new address, then confirms it', async () => {
    const alert = spyOnAlert();
    const mocks = mockAccountApi();
    await render(<ChangeEmailForm />, { wrapper: createWrapper() });

    await fireEvent.changeText(await screen.findByLabelText('New email'), 'new@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret12');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    await waitFor(() =>
      expect(mocks.requestEmailChange).toHaveBeenCalledWith(TEST_EMAIL, 'secret12', 'new@example.com')
    );
    expect(
      await screen.findByText('Enter the 6-digit code we sent to new@example.com.')
    ).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Code'), '12');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm new email' }));
    expect(await screen.findByText('Enter the 6-digit code from the email.')).toBeOnTheScreen();
    expect(mocks.verifyEmailChange).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Code'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm new email' }));
    await waitFor(() =>
      expect(mocks.verifyEmailChange).toHaveBeenCalledWith('new@example.com', '123456')
    );
    expect(alert).toHaveBeenCalledWith('Email changed', 'You now sign in with new@example.com.');
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows an email that cannot be used under the email field', async () => {
    const mocks = mockAccountApi();
    mocks.requestEmailChange.mockRejectedValue(
      new AccountServiceError("That email can't be used. Try another one.", 'email_unavailable')
    );
    await render(<ChangeEmailForm />, { wrapper: createWrapper() });

    await fireEvent.changeText(await screen.findByLabelText('New email'), 'taken@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret12');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    expect(await screen.findByText("That email can't be used. Try another one.")).toBeOnTheScreen();
    expect(screen.queryByLabelText('Code')).toBeNull();
  });
});

describe('DeleteAccountForm', () => {
  async function submit(password: string) {
    await fireEvent.changeText(await screen.findByLabelText('Password'), password);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  }

  it('explains what is deleted and asks for the password', async () => {
    const mocks = mockAccountApi();
    await render(<DeleteAccountForm />, { wrapper: createWrapper() });

    expect(
      await screen.findByText(
        "This permanently deletes your account, programs, workouts, notes and custom exercises. This can't be undone."
      )
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(await screen.findByText('Enter your password.')).toBeOnTheScreen();
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it('asks once more, then deletes, clears this phone and signs out', async () => {
    const alert = spyOnAlert();
    const mocks = mockAccountApi();
    resetWorkoutStore([endWorkout(testWorkout(), '2026-12-07T18:00:00.000Z')]);
    await render(<DeleteAccountForm />, { wrapper: createWrapper() });

    expect(
      await screen.findByText("Workouts on this phone that haven't synced are deleted too.")
    ).toBeOnTheScreen();
    await submit('secret12');
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Delete your account?', expect.any(String), expect.any(Array))
    );
    expect(mocks.deleteAccount).not.toHaveBeenCalled();

    pressAlertButton(alert, 'Delete account');
    await waitFor(() => expect(mocks.signOutLocally).toHaveBeenCalled());
    expect(mocks.deleteAccount).toHaveBeenCalledWith('secret12');
    expect(workoutStore.getSnapshot()).toEqual([]);
  });

  it('shows a wrong password under its field and keeps the account', async () => {
    const alert = spyOnAlert();
    const mocks = mockAccountApi();
    mocks.deleteAccount.mockRejectedValue(
      new AccountServiceError('That password is incorrect.', 'wrong_password')
    );
    resetWorkoutStore([endWorkout(testWorkout(), '2026-12-07T18:00:00.000Z')]);
    await render(<DeleteAccountForm />, { wrapper: createWrapper() });

    await submit('wrong');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    pressAlertButton(alert, 'Delete account');

    expect(await screen.findByText('That password is incorrect.')).toBeOnTheScreen();
    expect(mocks.signOutLocally).not.toHaveBeenCalled();
    expect(workoutStore.getSnapshot()).toHaveLength(1);
  });
});
