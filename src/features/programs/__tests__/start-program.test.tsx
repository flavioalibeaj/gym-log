import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { StartProgramForm } from '@/features/programs/components/StartProgramForm';
import {
  createWrapper,
  mockProgramsApi,
  pressAlertButton,
  spyOnAlert,
  testProgramSummary,
  testSplit,
} from '@/features/programs/test-utils';

const mockDismissTo = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { dismissTo: (...args: unknown[]) => mockDismissTo(...args) },
  Stack: { Screen: () => null },
}));

// Monday 7 Dec 2026.
const TODAY = '2026-12-07';

beforeEach(() => {
  jest.restoreAllMocks();
  mockDismissTo.mockReset();
});

async function renderForm(programs = [testProgramSummary({ status: 'saved' })]) {
  const mocks = mockProgramsApi({ programs });
  await render(<StartProgramForm split={testSplit()} today={TODAY} />, { wrapper: createWrapper() });
  await waitFor(() => expect(mocks.listPrograms).toHaveBeenCalled());
  return mocks;
}

describe('StartProgramForm', () => {
  it('starts with the split defaults', async () => {
    const mocks = await renderForm();

    expect(screen.getByRole('radio', { name: 'Push A on Monday' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Pull A on Tuesday' })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'Start program' }));

    await waitFor(() =>
      expect(mocks.startProgram).toHaveBeenCalledWith({
        templateId: 'split-ppl',
        name: 'Push/Pull/Legs',
        scheduleMode: 'fixed_weekdays',
        totalWeeks: 8,
        startDate: TODAY,
        weekdays: [1, 2],
      })
    );
    expect(mockDismissTo).toHaveBeenCalledWith('/program');
  });

  it('rejects two days on the same weekday', async () => {
    const mocks = await renderForm();

    await fireEvent.press(screen.getByRole('radio', { name: 'Pull A on Monday' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start program' }));

    expect(await screen.findByText('Each weekday can only be used once.')).toBeOnTheScreen();
    expect(mocks.startProgram).not.toHaveBeenCalled();
  });

  it('sends no weekdays in sequence mode and uses the chosen weeks and date', async () => {
    const mocks = await renderForm();

    await fireEvent.press(screen.getByRole('radio', { name: 'Next in sequence' }));
    expect(screen.queryByRole('radio', { name: 'Push A on Monday' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '12 weeks' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tomorrow' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start program' }));

    await waitFor(() =>
      expect(mocks.startProgram).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduleMode: 'sequence',
          totalWeeks: 12,
          startDate: '2026-12-08',
          weekdays: null,
        })
      )
    );
  });

  it('asks before ending the current active program', async () => {
    const alert = spyOnAlert();
    const mocks = await renderForm([testProgramSummary({ name: 'Old PPL' })]);

    await fireEvent.press(screen.getByRole('button', { name: 'Start program' }));

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toContain('Old PPL');
    expect(mocks.startProgram).not.toHaveBeenCalled();

    pressAlertButton(alert, 'Start new program');
    await waitFor(() => expect(mocks.startProgram).toHaveBeenCalled());
  });

  it('shows a server error', async () => {
    const mocks = await renderForm();
    mocks.startProgram.mockRejectedValue(new Error('boom'));

    await fireEvent.press(screen.getByRole('button', { name: 'Start program' }));

    expect(await screen.findByText('Unable to start the program. Try again.')).toBeOnTheScreen();
    expect(mockDismissTo).not.toHaveBeenCalled();
  });
});
