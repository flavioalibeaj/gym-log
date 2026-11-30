import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProgramHistory } from '@/features/history/components/ProgramHistory';
import { WorkoutDetailScreen } from '@/features/history/components/WorkoutDetailView';
import { WorkoutHistory } from '@/features/history/components/WorkoutHistory';
import {
  createWrapper,
  mockHistoryApi,
  testHistoryExercise,
  testProgramEntry,
  testSet,
  testWorkoutDetail,
  testWorkoutEntry,
} from '@/features/history/test-utils';
import { endWorkout, toggleSetComplete, updateSet } from '@/features/workout/session';
import { resetWorkoutStore, testWorkout } from '@/features/workout/test-utils';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  Stack: { Screen: () => null },
}));

const TODAY = '2026-12-08';

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
  resetWorkoutStore();
});

/** Push A from the test program, finished on this device with one "10f" set of bench. */
function finishedLocalWorkout() {
  let workout = testWorkout();
  workout = updateSet(workout, 'id-1', 'id-2', { weightKg: 100, reps: 10, failedLastRep: true });
  workout = toggleSetComplete(workout, 'id-1', 'id-2', '2026-12-07T17:10:00.000Z');
  return endWorkout(workout, '2026-12-07T18:00:00.000Z');
}

async function renderList(programId: string | null = null, onFilter = jest.fn()) {
  await render(<WorkoutHistory programId={programId} today={TODAY} onFilter={onFilter} />, {
    wrapper: createWrapper(),
  });
  return onFilter;
}

describe('WorkoutHistory', () => {
  it('shows an empty state', async () => {
    mockHistoryApi();
    await renderList();
    expect(
      await screen.findByText('No workouts logged yet. Finished workouts show up here.')
    ).toBeOnTheScreen();
  });

  it('shows an error with retry', async () => {
    const mocks = mockHistoryApi();
    mocks.listWorkouts.mockRejectedValue(new Error('boom'));
    await renderList();

    expect(await screen.findByText("Couldn't load your workouts.")).toBeOnTheScreen();
    mocks.listWorkouts.mockResolvedValue([testWorkoutEntry()]);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Pull A')).toBeOnTheScreen();
  });

  it('lists workouts newest first, with unsynced ones from the device, and opens one', async () => {
    resetWorkoutStore([finishedLocalWorkout()]);
    mockHistoryApi({
      workouts: [testWorkoutEntry({ skippedCount: 1 })],
      programs: [testProgramEntry()],
    });
    await renderList();

    await screen.findByText('Pull A');
    const rows = screen.getAllByRole('button', { name: /, (Today|Yesterday|\w{3}, )/ });
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      'Push A, Yesterday',
      'Pull A, Tue, 1 Dec 2026',
    ]);
    expect(screen.getByText('Not synced')).toBeOnTheScreen();
    expect(screen.getByText('1 h 00 min · 10 sets · 1 skipped')).toBeOnTheScreen();
    // The unsynced workout gets its program name from the program list.
    expect(await screen.findAllByText('My PPL · Week 1')).toHaveLength(2);

    await fireEvent.press(screen.getByRole('button', { name: 'Pull A, Tue, 1 Dec 2026' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/history/[workoutId]',
      params: { workoutId: 'workout-server' },
    });
  });

  it('filters by program', async () => {
    const mocks = mockHistoryApi({
      programs: [testProgramEntry(), testProgramEntry({ id: 'program-2', name: 'Old UL', workoutCount: 0 })],
    });
    const onFilter = await renderList('program-1');

    expect(await screen.findByText('No workouts in this program yet.')).toBeOnTheScreen();
    expect(mocks.listWorkouts).toHaveBeenCalledWith({ programId: 'program-1' }, 0);
    // Programs without workouts aren't offered.
    expect(screen.queryByRole('button', { name: 'Show workouts of Old UL' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Show all workouts' }));
    expect(onFilter).toHaveBeenCalledWith(null);
  });
});

describe('WorkoutDetailScreen', () => {
  it('shows every exercise and set with markers, notes, skipped and swapped exercises', async () => {
    mockHistoryApi({
      workout: testWorkoutDetail({
        exercises: [
          testHistoryExercise({
            swappedFromExerciseId: 'ex-row',
            swappedFromName: 'Barbell Row',
            sets: [
              testSet({ setNumber: 1, reps: 10, failedLastRep: true, note: 'Grip slipped' }),
              testSet({ id: 'set-2', setNumber: 2, reps: 8, repsUncertain: true, rir: 2 }),
            ],
          }),
          testHistoryExercise({
            id: 'we-fly',
            exerciseId: 'ex-fly',
            exerciseName: 'Cable Chest Fly',
            status: 'skipped',
            sets: [],
          }),
        ],
      }),
    });
    await render(<WorkoutDetailScreen id="workout-server" />, { wrapper: createWrapper() });

    expect(await screen.findByText('Barbell Bench Press')).toBeOnTheScreen();
    expect(screen.getByText('Swapped from Barbell Row')).toBeOnTheScreen();
    expect(screen.getByText('100 kg × 10f')).toBeOnTheScreen();
    expect(screen.getByText('Grip slipped')).toBeOnTheScreen();
    expect(screen.getByText('100 kg × 8?')).toBeOnTheScreen();
    expect(screen.getByText('unsure · RIR 2')).toBeOnTheScreen();
    expect(screen.getByText('Cable Chest Fly')).toBeOnTheScreen();
    expect(screen.getByText('Skipped')).toBeOnTheScreen();
  });

  it('shows a workout that is only on this device without asking the server', async () => {
    resetWorkoutStore([finishedLocalWorkout()]);
    const mocks = mockHistoryApi();
    await render(<WorkoutDetailScreen id="workout-1" />, { wrapper: createWrapper() });

    expect(await screen.findByText('100 kg × 10f')).toBeOnTheScreen();
    // Exercises without a completed set count as skipped, like the sync.
    expect(screen.getAllByText('Skipped').length).toBeGreaterThan(0);
    expect(mocks.getWorkout).not.toHaveBeenCalled();
  });

  it('says when the workout does not exist', async () => {
    mockHistoryApi({ workout: null });
    await render(<WorkoutDetailScreen id="missing" />, { wrapper: createWrapper() });
    expect(await screen.findByText("This workout doesn't exist anymore.")).toBeOnTheScreen();
  });
});

describe('ProgramHistory', () => {
  it('lists programs with dates and workout counts, including unsynced workouts', async () => {
    resetWorkoutStore([finishedLocalWorkout()]);
    mockHistoryApi({
      programs: [
        testProgramEntry({ id: 'program-old', name: 'Old UL', status: 'completed', workoutCount: 12 }),
        testProgramEntry({ workoutCount: 2 }),
        testProgramEntry({ id: 'program-copy', name: 'PPL copy', status: 'saved', workoutCount: 0 }),
      ],
    });
    const onOpen = jest.fn();
    await render(<ProgramHistory onOpen={onOpen} />, { wrapper: createWrapper() });

    const rows = await screen.findAllByRole('button');
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      'My PPL, 3 workouts',
      'Old UL, 12 workouts',
      'PPL copy, 0 workouts',
    ]);
    expect(screen.getAllByText('Started Mon, 7 Dec 2026 · 8 weeks')).toHaveLength(2);
    expect(screen.getByText('Saved copy · 8 weeks')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Old UL, 12 workouts' }));
    expect(onOpen).toHaveBeenCalledWith('program-old');
  });
});
