import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { Dashboard } from '@/features/dashboard/components/Dashboard';
import {
  createWrapper,
  mockDashboardApi,
  pressAlertButton,
  spyOnAlert,
  testLastSession,
  testProgram,
} from '@/features/dashboard/test-utils';
import { endWorkout, toggleSetComplete } from '@/features/workout/session';
import { resetWorkoutStore, testWorkout } from '@/features/workout/test-utils';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));
jest.mock('@/features/workout/rest-notifications', () => ({
  prepareRestNotifications: jest.fn(async () => false),
  scheduleRestEnd: jest.fn(async () => null),
  cancelRestEnd: jest.fn(async () => {}),
}));

// The test program starts Monday 7 Dec 2026: Push A on Mondays, Pull A on Tuesdays.
const MON = '2026-12-07';
const WED = '2026-12-09';

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
  resetWorkoutStore();
});

async function renderDashboard(today: string) {
  await render(<Dashboard today={today} />, { wrapper: createWrapper() });
}

describe('Dashboard', () => {
  it('offers to choose a split without an active program', async () => {
    mockDashboardApi({ active: null });
    await renderDashboard(MON);

    expect(await screen.findByText('No active program')).toBeOnTheScreen();
    expect(
      await screen.findByText('No workouts logged yet. Your first one shows up here.')
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a split' }));
    expect(mockPush).toHaveBeenCalledWith('/program/splits');
  });

  it('shows an error with retry when the program fails to load', async () => {
    const mocks = mockDashboardApi();
    mocks.getActiveProgram.mockRejectedValue(new Error('boom'));
    await renderDashboard(MON);

    expect(await screen.findByText("Couldn't load your program.")).toBeOnTheScreen();
    mocks.getActiveProgram.mockResolvedValue(testProgram());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Week 1 of 8')).toBeOnTheScreen();
  });

  it("shows today's workout with this week's sets and starts it", async () => {
    const mocks = mockDashboardApi();
    await renderDashboard(MON);

    expect(await screen.findByText('Week 1 of 8')).toBeOnTheScreen();
    expect(screen.getByText('My PPL')).toBeOnTheScreen();
    expect(screen.getByText('Push A')).toBeOnTheScreen();
    expect(screen.getByText('4 × 5–8')).toBeOnTheScreen();
    expect(mocks.listWeekWorkouts).toHaveBeenCalledWith('program-1', 1);
    expect(mocks.listSkippedDayIds).toHaveBeenCalledWith('program-1', 1);
    expect(mocks.getLastProgramWorkout).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Start workout Push A' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/workout/[id]',
      params: { id: 'new', dayId: 'day-a', week: '1' },
    });
  });

  it('shows a done workout without a start button', async () => {
    mockDashboardApi({ weekWorkouts: [{ programDayId: 'day-a', programWeek: 1, date: MON }] });
    await renderDashboard(MON);

    expect(await screen.findByText('Done')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Start workout/ })).toBeNull();
  });

  it('shows a rest day', async () => {
    mockDashboardApi({
      weekWorkouts: [
        { programDayId: 'day-a', programWeek: 1, date: MON },
        { programDayId: 'day-b', programWeek: 1, date: '2026-12-08' },
      ],
    });
    await renderDashboard(WED);

    expect(await screen.findByText('Rest day')).toBeOnTheScreen();
    expect(screen.queryByText(/You missed/)).toBeNull();
  });

  it('offers a missed day: Do it now starts it, Skip hides it', async () => {
    const mocks = mockDashboardApi({
      weekWorkouts: [{ programDayId: 'day-a', programWeek: 1, date: MON }],
    });
    await renderDashboard(WED);

    expect(await screen.findByText(/You missed/)).toBeOnTheScreen();
    expect(screen.getByText(/on Tuesday/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Do Pull A now' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/workout/[id]',
      params: { id: 'new', dayId: 'day-b', week: '1' },
    });

    mocks.listSkippedDayIds.mockResolvedValue(['day-b']);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip Pull A' }));
    await waitFor(() => expect(screen.queryByText(/You missed/)).toBeNull());
    expect(mocks.skipDay).toHaveBeenCalledWith('day-b', 1);
  });

  it('shows the next day in sequence mode', async () => {
    const mocks = mockDashboardApi({
      active: testProgram({ schedule_mode: 'sequence' }),
      lastProgramWorkout: { programDayId: 'day-a', programWeek: 1, date: '2026-12-05' },
    });
    await renderDashboard(WED);

    expect(await screen.findByText('Pull A')).toBeOnTheScreen();
    expect(mocks.getLastProgramWorkout).toHaveBeenCalledWith('program-1');
    expect(mocks.listWeekWorkouts).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start workout Pull A' })).toBeOnTheScreen();
  });

  it("shows a program that hasn't started yet", async () => {
    mockDashboardApi();
    await renderDashboard('2026-12-01');

    expect(await screen.findByText('Starts Mon, 7 Dec 2026 · 8 weeks')).toBeOnTheScreen();
    expect(screen.getByText('Push A')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Start workout/ })).toBeNull();
  });

  it('offers Extend, Finish and Start a new program after the last week', async () => {
    const alert = spyOnAlert();
    const mocks = mockDashboardApi();
    await renderDashboard('2027-02-01');

    expect(await screen.findByText('Program complete')).toBeOnTheScreen();
    expect(screen.getByText('All 8 weeks done')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Extend by 2 weeks' }));
    await waitFor(() => expect(mocks.setTotalWeeks).toHaveBeenCalledWith('program-1', 10));

    await fireEvent.press(screen.getByRole('button', { name: 'Finish program' }));
    pressAlertButton(alert, 'Finish');
    await waitFor(() => expect(mocks.finishProgram).toHaveBeenCalledWith('program-1'));

    await fireEvent.press(screen.getByRole('button', { name: 'Start a new program' }));
    expect(mockPush).toHaveBeenCalledWith('/program/splits');
  });

  it('shows the last session', async () => {
    mockDashboardApi({ lastSession: testLastSession() });
    await renderDashboard(MON);

    expect(await screen.findByText('Yesterday · 1 h 05 min · 12 sets')).toBeOnTheScreen();
  });
});

describe('Dashboard with workouts on this phone', () => {
  it('shows a Resume / Discard banner for the workout in progress', async () => {
    const alert = spyOnAlert();
    resetWorkoutStore([testWorkout()]);
    mockDashboardApi();
    await renderDashboard(MON);

    expect(await screen.findByText('Workout in progress')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Resume Push A' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout/[id]', params: { id: 'workout-1' } });
    // The today card resumes too, instead of starting another workout.
    expect(screen.getByRole('button', { name: 'Resume workout Push A' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Start workout Push A' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Discard Push A' }));
    await act(async () => pressAlertButton(alert, 'Discard'));
    expect(screen.queryByText('Workout in progress')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Start workout Push A' })).toBeOnTheScreen();
  });

  it('counts a completed workout that has not synced yet', async () => {
    let workout = testWorkout({ startedAt: '2026-12-07T08:00:00.000Z' });
    workout = toggleSetComplete(workout, 'id-1', 'id-2', '2026-12-07T08:10:00.000Z');
    workout = endWorkout(workout, '2026-12-07T09:00:00.000Z');
    resetWorkoutStore([workout]);
    mockDashboardApi();
    await renderDashboard(MON);

    // Push A is done today, the last session is the local one, and the count shows.
    expect(await screen.findByText('Done')).toBeOnTheScreen();
    expect(screen.getByText('Today · 1 h 00 min · 1 set')).toBeOnTheScreen();
    expect(screen.getByText('1 workout not synced')).toBeOnTheScreen();
  });

  it('warns before signing out with workouts that have not synced', async () => {
    const alert = spyOnAlert();
    resetWorkoutStore([endWorkout(testWorkout(), '2026-12-07T18:00:00.000Z')]);
    mockDashboardApi();
    await renderDashboard(MON);

    await fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));
    expect(alert).toHaveBeenCalledWith(
      'Sign out?',
      '1 workout not synced yet. It stays on this phone and continues when you sign in again.',
      expect.any(Array)
    );
  });
});
