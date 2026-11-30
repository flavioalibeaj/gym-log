import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createWrapper, mockAccountApi } from '@/features/account/test-utils';
import { DEFAULT_PROFILE, ProfileServiceError } from '@/features/profile/api';
import { SettingsScreen } from '@/features/profile/components/SettingsScreen';
import { profileUpdateSchema, withUnitDefaults } from '@/features/profile/schemas';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
});

const radio = (name: string) => screen.getByRole('radio', { name });

describe('SettingsScreen', () => {
  it('shows the saved settings', async () => {
    mockAccountApi({ profile: { ...DEFAULT_PROFILE, unit: 'lb', weight_step: 5, theme: 'dark' } });
    await render(<SettingsScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText('Units')).toBeOnTheScreen();
    expect(radio('lb')).toBeChecked();
    expect(radio('5 lb')).toBeChecked();
    expect(radio('Dark')).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Keep screen on during workout' })).toBeChecked();
  });

  it('saves a change right away', async () => {
    const mocks = mockAccountApi();
    await render(<SettingsScreen />, { wrapper: createWrapper() });

    await fireEvent(await screen.findByRole('switch', { name: 'Show RIR field' }), 'valueChange', true);
    await waitFor(() =>
      expect(mocks.updateProfile).toHaveBeenCalledWith('user-1', { show_rir: true })
    );
    await fireEvent.press(radio('Vibration'));
    await waitFor(() =>
      expect(mocks.updateProfile).toHaveBeenCalledWith('user-1', { timer_alert: 'vibration' })
    );
  });

  it('resets the weight step when the unit changes', async () => {
    const mocks = mockAccountApi();
    await render(<SettingsScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('radio', { name: 'lb' }));
    await waitFor(() =>
      expect(mocks.updateProfile).toHaveBeenCalledWith('user-1', { unit: 'lb', weight_step: 5 })
    );
    expect(await screen.findByRole('radio', { name: '5 lb' })).toBeChecked();
  });

  it('rolls a failed change back and says why', async () => {
    const mocks = mockAccountApi();
    mocks.updateProfile.mockRejectedValue(
      new ProfileServiceError("You're offline. Check your connection and try again.", 'network_error')
    );
    await render(<SettingsScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('radio', { name: 'Light' }));
    expect(
      await screen.findByText("You're offline. Check your connection and try again.")
    ).toBeOnTheScreen();
    expect(radio('System')).toBeChecked();
  });

  it('shows an error with retry when the settings fail to load', async () => {
    const mocks = mockAccountApi();
    mocks.getProfile.mockRejectedValueOnce(new Error('boom'));
    await render(<SettingsScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Units')).toBeOnTheScreen();
  });

  it('opens the account screen', async () => {
    mockAccountApi();
    await render(<SettingsScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Account' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/account');
  });
});

describe('profile settings rules', () => {
  it('gives a new unit its default step unless one is chosen', () => {
    expect(withUnitDefaults({ unit: 'kg' })).toEqual({ unit: 'kg', weight_step: 2.5 });
    expect(withUnitDefaults({ unit: 'lb', weight_step: 10 })).toEqual({ unit: 'lb', weight_step: 10 });
    expect(withUnitDefaults({ show_rir: true })).toEqual({ show_rir: true });
  });

  it('rejects values the database would reject', () => {
    expect(profileUpdateSchema.safeParse({ weight_step: 0 }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ default_rest_seconds: 4000 }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ theme: 'blue' }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ unknown: true }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ theme: 'dark', unit: 'lb' }).success).toBe(true);
  });
});
