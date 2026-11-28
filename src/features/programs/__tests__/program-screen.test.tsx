import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ProgramDetailScreen from '@/app/(tabs)/program/[programId]';
import ScheduleScreen from '@/app/(tabs)/program/[programId]/schedule';
import ProgramScreen from '@/app/(tabs)/program';
import { planService } from '@/features/programs/api';
import {
  createWrapper,
  mockProgramsApi,
  pressAlertButton,
  spyOnAlert,
  testProgram,
  testProgramSummary,
} from '@/features/programs/test-utils';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: (...args: unknown[]) => mockBack(...args),
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
  mockBack.mockReset();
  mockDismissTo.mockReset();
});

describe('ProgramScreen (active program)', () => {
  it('offers to choose a split when there is no active program', async () => {
    mockProgramsApi({ active: null, programs: [] });
    await render(<ProgramScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Choose a split' }));
    expect(mockPush).toHaveBeenCalledWith('/program/splits');
    expect(screen.queryByRole('button', { name: 'Saved copies' })).toBeNull();
  });

  it('shows an error with retry', async () => {
    const mocks = mockProgramsApi();
    mocks.getActiveProgram.mockRejectedValue(new Error('boom'));
    await render(<ProgramScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText("Couldn't load your program.")).toBeOnTheScreen();
    mocks.getActiveProgram.mockResolvedValue(testProgram());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('My PPL')).toBeOnTheScreen();
  });

  it('shows the days and their exercises', async () => {
    mockProgramsApi();
    await render(<ProgramScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText('My PPL')).toBeOnTheScreen();
    expect(screen.getByText('Push A')).toBeOnTheScreen();
    expect(screen.getByText('Cable Chest Fly')).toBeOnTheScreen();
    expect(screen.getByText('weeks 1–3: 3 sets · weeks 4+: 4 sets')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Customize Push A' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/program/day',
      params: { kind: 'program', planId: 'program-1', dayId: 'day-a' },
    });
  });

  it('saves a copy before reverting when asked', async () => {
    const alert = spyOnAlert();
    const mocks = mockProgramsApi();
    await render(<ProgramScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Revert to original' }));
    expect(alert.mock.calls[0][0]).toBe('Revert to original?');
    pressAlertButton(alert, 'Save copy & revert');

    await waitFor(() => expect(mocks.revertProgram).toHaveBeenCalledWith('program-1'));
    expect(mocks.duplicateProgram).toHaveBeenCalledWith('program-1', 'My PPL (before revert)');
    expect(mocks.duplicateProgram.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.revertProgram.mock.invocationCallOrder[0]
    );
  });

  it('can revert without a copy', async () => {
    const alert = spyOnAlert();
    const mocks = mockProgramsApi();
    await render(<ProgramScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Revert to original' }));
    pressAlertButton(alert, 'Revert');

    await waitFor(() => expect(mocks.revertProgram).toHaveBeenCalledWith('program-1'));
    expect(mocks.duplicateProgram).not.toHaveBeenCalled();
  });

  it('hides revert when the split no longer exists', async () => {
    mockProgramsApi({ active: testProgram({ template_id: null }) });
    await render(<ProgramScreen />, { wrapper: createWrapper() });

    await screen.findByText('My PPL');
    expect(screen.queryByRole('button', { name: 'Revert to original' })).toBeNull();
  });

  it('extends the program', async () => {
    const mocks = mockProgramsApi();
    await render(<ProgramScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Add 2 weeks' }));
    await waitFor(() => expect(mocks.setTotalWeeks).toHaveBeenCalledWith('program-1', 10));
  });
});

describe('ProgramDetailScreen (saved copy)', () => {
  const saved = testProgram({ id: 'program-2', name: 'My PPL – SLDL', status: 'saved' });

  async function renderSaved() {
    const alert = spyOnAlert();
    const mocks = mockProgramsApi({
      program: saved,
      programs: [testProgramSummary(), testProgramSummary({ id: 'program-2', status: 'saved' })],
    });
    mockParams = { programId: 'program-2' };
    await render(<ProgramDetailScreen />, { wrapper: createWrapper() });
    await screen.findByText('My PPL – SLDL');
    await waitFor(() => expect(mocks.listPrograms).toHaveBeenCalled());
    return { alert, mocks };
  }

  it('asks before ending the current program, then activates', async () => {
    const { alert, mocks } = await renderSaved();

    await fireEvent.press(screen.getByRole('button', { name: 'Activate program' }));
    expect(alert.mock.calls[0][0]).toBe('End your current program?');
    pressAlertButton(alert, 'Activate');

    await waitFor(() =>
      expect(mocks.activateProgram).toHaveBeenCalledWith('program-2', expect.any(String))
    );
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith('/program'));
  });

  it('deletes after confirmation', async () => {
    const { alert, mocks } = await renderSaved();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete program' }));
    pressAlertButton(alert, 'Delete');

    await waitFor(() => expect(mocks.deleteProgram).toHaveBeenCalledWith('program-2'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
  });
});

describe('ScheduleScreen', () => {
  async function renderSchedule() {
    const mocks = mockProgramsApi();
    mockParams = { programId: 'program-1' };
    await render(<ScheduleScreen />, { wrapper: createWrapper() });
    await screen.findByRole('button', { name: 'Save schedule' });
    return mocks;
  }

  it('saves the day order, then the weekdays in that order', async () => {
    const reorder = jest.spyOn(planService, 'reorderDays').mockResolvedValue();
    const mocks = await renderSchedule();

    await fireEvent.press(screen.getByRole('button', { name: 'Move Pull A up' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Push A on Wednesday' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save schedule' }));

    await waitFor(() =>
      expect(mocks.setSchedule).toHaveBeenCalledWith('program-1', 'fixed_weekdays', [2, 3])
    );
    expect(reorder).toHaveBeenCalledWith('program', 'program-1', ['day-b', 'day-a']);
    expect(mockBack).toHaveBeenCalled();
  });

  it('rejects two days on one weekday', async () => {
    const mocks = await renderSchedule();

    await fireEvent.press(screen.getByRole('radio', { name: 'Pull A on Monday' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save schedule' }));

    expect(await screen.findByText('Each weekday can only be used once.')).toBeOnTheScreen();
    expect(mocks.setSchedule).not.toHaveBeenCalled();
  });

  it("doesn't reorder when the order is unchanged", async () => {
    const reorder = jest.spyOn(planService, 'reorderDays').mockResolvedValue();
    const mocks = await renderSchedule();

    await fireEvent.press(screen.getByRole('radio', { name: 'Next in sequence' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save schedule' }));

    await waitFor(() =>
      expect(mocks.setSchedule).toHaveBeenCalledWith('program-1', 'sequence', [1, 2])
    );
    expect(reorder).not.toHaveBeenCalled();
  });
});
