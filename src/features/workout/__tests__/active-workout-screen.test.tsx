import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';

import { ProgramsServiceError } from '@/features/programs/api';
import { ActiveWorkout } from '@/features/workout/components/ActiveWorkout';
import { StartWorkout } from '@/features/workout/components/StartWorkout';
import { cancelRestEnd, scheduleRestEnd } from '@/features/workout/rest-notifications';
import type { LastTimeMap } from '@/features/workout/session';
import { workoutStore } from '@/features/workout/store';
import {
  createWrapper,
  mockWorkoutApi,
  pressAlertButton,
  resetWorkoutStore,
  spyOnAlert,
  testWorkout,
} from '@/features/workout/test-utils';

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockUuid = 0;

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    back: (...args: unknown[]) => mockBack(...args),
    canGoBack: () => true,
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockUuid}` }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(async () => {}),
}));
jest.mock('@/features/workout/rest-notifications', () => ({
  prepareRestNotifications: jest.fn(async () => true),
  scheduleRestEnd: jest.fn(async () => 'notification-1'),
  cancelRestEnd: jest.fn(async () => {}),
}));

const LAST_SETS: LastTimeMap = {
  'ex-bench': {
    workoutId: 'old-1',
    startedAt: '2026-11-30T17:00:00+00:00',
    sets: [
      { setNumber: 1, weightKg: 80, reps: 8, durationSeconds: null, distanceM: null, failedLastRep: false, repsUncertain: false },
      { setNumber: 2, weightKg: 80, reps: 7, durationSeconds: null, distanceM: null, failedLastRep: true, repsUncertain: true },
    ],
  },
};

beforeEach(() => {
  jest.restoreAllMocks();
  jest.mocked(scheduleRestEnd).mockClear();
  jest.mocked(cancelRestEnd).mockClear();
  mockReplace.mockReset();
  mockBack.mockReset();
  mockUuid = 0;
});

function stored() {
  return workoutStore.get('workout-1')?.workout;
}

async function renderWorkout() {
  await render(<ActiveWorkout workoutId="workout-1" />, { wrapper: createWrapper() });
  await screen.findByText('Barbell Bench Press');
}

describe('StartWorkout', () => {
  it('copies the program day onto the device and opens it', async () => {
    resetWorkoutStore();
    mockWorkoutApi({ lastSets: LAST_SETS });
    await render(<StartWorkout dayId="day-a" week={4} />, { wrapper: createWrapper() });

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const workout = workoutStore.inProgress()?.workout;
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/workout/[id]', params: { id: workout?.id } });
    expect(workout?.dayName).toBe('Push A');
    expect(workout?.programWeek).toBe(4);
    // Week 4: the fly has 4 sets; the bench is pre-filled from last time.
    expect(workout?.exercises[1].sets).toHaveLength(4);
    expect(workout?.exercises[0].sets[0]).toMatchObject({ weightKg: 80, reps: 8, failedLastRep: false });
  });

  it('opens the workout already in progress instead of starting another', async () => {
    resetWorkoutStore([testWorkout()]);
    mockWorkoutApi();
    await render(<StartWorkout dayId="day-b" week={1} />, { wrapper: createWrapper() });

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/workout/[id]', params: { id: 'workout-1' } })
    );
    expect(workoutStore.getSnapshot()).toHaveLength(1);
  });
});

describe('ActiveWorkout', () => {
  it('shows notes and last time, and logs a set with rep markers', async () => {
    resetWorkoutStore([testWorkout({}, LAST_SETS)]);
    mockWorkoutApi({ lastSets: LAST_SETS, notes: { 'ex-bench': 'Elbows tucked' } });
    await renderWorkout();

    expect(await screen.findByText('Last time: 80 kg × 8, 80 kg × 7f?')).toBeOnTheScreen();
    expect(screen.getAllByText('First time in this program')).toHaveLength(2);
    expect(await screen.findByText('Elbows tucked')).toBeOnTheScreen();
    expect(screen.getByText('4 × 5–8 · rest 150s')).toBeOnTheScreen();
    // Column labels once per exercise, above its sets.
    expect(screen.getAllByText('Reps', { includeHiddenElements: true })).toHaveLength(3);
    expect(screen.getAllByText('kg', { includeHiddenElements: true })).toHaveLength(3);

    await fireEvent.changeText(screen.getByLabelText('Barbell Bench Press set 1 reps'), '10f?');
    expect(screen.getByLabelText('Barbell Bench Press set 1 reps').props.value).toBe('10');
    expect(stored()?.exercises[0].sets[0]).toMatchObject({ reps: 10, failedLastRep: true, repsUncertain: true });
    expect(screen.getByRole('switch', { name: 'Barbell Bench Press set 1 failed last rep' })).toBeChecked();

    await fireEvent.changeText(screen.getByLabelText('Barbell Bench Press set 1 weight'), '82.5');
    expect(stored()?.exercises[0].sets[0].weightKg).toBe(82.5);
    await fireEvent.press(screen.getByRole('button', { name: 'Barbell Bench Press set 1 more weight' }));
    expect(stored()?.exercises[0].sets[0].weightKg).toBe(85);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Complete Barbell Bench Press set 1' }));
    expect(stored()?.exercises[0].sets[0].completedAt).not.toBeNull();
    expect(await screen.findByRole('timer', { name: /Rest, 2:30 left|Rest, 2:29 left/ })).toBeOnTheScreen();
    await waitFor(() => expect(scheduleRestEnd).toHaveBeenCalledWith(stored()?.rest?.endsAt, 'both'));
    await waitFor(() => expect(stored()?.rest?.notificationId).toBe('notification-1'));

    await fireEvent.press(screen.getByRole('button', { name: 'Skip rest' }));
    expect(stored()?.rest).toBeNull();
    expect(cancelRestEnd).toHaveBeenCalledWith('notification-1');

    // Tapping a done set again changes nothing and doesn't restart the rest.
    const tick = screen.getByRole('checkbox', { name: 'Complete Barbell Bench Press set 1' });
    const completedAt = stored()?.exercises[0].sets[0].completedAt;
    await fireEvent.press(tick);
    await fireEvent.press(tick);
    expect(stored()?.exercises[0].sets[0].completedAt).toBe(completedAt);
    expect(stored()?.rest).toBeNull();

    // Its rest was skipped, so it's locked: a long press changes nothing.
    await userEvent.setup().longPress(tick);
    expect(stored()?.exercises[0].sets[0].completedAt).toBe(completedAt);
  });

  it('un-ticks a set only during its own rest', async () => {
    resetWorkoutStore([testWorkout({}, LAST_SETS)]);
    mockWorkoutApi({ lastSets: LAST_SETS });
    await renderWorkout();
    const user = userEvent.setup();
    const tick = (n: number) => screen.getByRole('checkbox', { name: `Complete Barbell Bench Press set ${n}` });
    const done = (n: number) => stored()?.exercises[0].sets[n - 1].completedAt ?? null;

    // During its rest: a long press unticks it (and letting go doesn't re-tick it).
    await fireEvent.press(tick(1));
    await user.longPress(tick(1));
    expect(done(1)).toBeNull();
    expect(stored()?.rest).toBeNull();

    // Set 2's tick replaces set 1's rest, so set 1 is locked.
    await fireEvent.press(tick(1));
    await fireEvent.press(tick(2));
    await user.longPress(tick(1));
    expect(done(1)).not.toBeNull();

    // Skipping the rest locks set 2 too.
    await fireEvent.press(screen.getByRole('button', { name: 'Skip rest' }));
    await user.longPress(tick(2));
    expect(done(2)).not.toBeNull();
  });

  it('opens the sets of an exercise one at a time', async () => {
    resetWorkoutStore([testWorkout({}, LAST_SETS)]);
    mockWorkoutApi({ lastSets: LAST_SETS });
    await renderWorkout();
    const reps = (n: number) => screen.getByLabelText(`Barbell Bench Press set ${n} reps`);
    const tick = (n: number) => screen.getByRole('checkbox', { name: `Complete Barbell Bench Press set ${n}` });

    expect(reps(1)).toBeEnabled();
    expect(reps(2)).toBeDisabled();
    expect(tick(2)).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add a note to Barbell Bench Press set 2' })).toBeDisabled();

    await fireEvent.press(tick(1));
    expect(reps(2)).toBeEnabled();
    expect(reps(3)).toBeDisabled();
    // A ticked set stays editable.
    expect(reps(1)).toBeEnabled();
  });

  it('keeps every typed digit', async () => {
    resetWorkoutStore([testWorkout()]);
    mockWorkoutApi();
    await renderWorkout();

    const reps = screen.getByLabelText('Barbell Bench Press set 1 reps');
    await userEvent.setup().type(reps, '12');
    expect(reps.props.value).toBe('12');
    expect(stored()?.exercises[0].sets[0].reps).toBe(12);
  });

  it('only ticks a set once its fields are filled in', async () => {
    resetWorkoutStore([testWorkout()]);
    mockWorkoutApi();
    await renderWorkout();

    const tick = screen.getByRole('checkbox', { name: 'Complete Barbell Bench Press set 1' });
    await fireEvent.changeText(screen.getByLabelText('Barbell Bench Press set 1 reps'), '8');
    await fireEvent.press(tick);
    expect(stored()?.exercises[0].sets[0].completedAt).toBeNull();
    expect(stored()?.rest).toBeNull();
    expect(screen.getByText('Enter the weight to finish the set.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Barbell Bench Press set 1 weight'), '0');
    expect(screen.queryByText('Enter the weight to finish the set.')).toBeNull();
    await fireEvent.press(tick);
    expect(stored()?.exercises[0].sets[0].completedAt).not.toBeNull();
  });

  it('adds a note to a set', async () => {
    resetWorkoutStore([testWorkout()]);
    mockWorkoutApi();
    await renderWorkout();

    await fireEvent.press(screen.getByRole('button', { name: 'Add a note to Barbell Bench Press set 1' }));
    await fireEvent.changeText(screen.getByLabelText('Set note'), 'Grip slipped');
    await fireEvent.press(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(stored()?.exercises[0].sets[0].note).toBe('Grip slipped'));
  });

  it('skips an exercise and removes and adds sets', async () => {
    resetWorkoutStore([testWorkout()]);
    mockWorkoutApi();
    await renderWorkout();

    await fireEvent.press(screen.getByRole('button', { name: 'Skip Cable Chest Fly' }));
    expect(stored()?.exercises[1].status).toBe('skipped');
    expect(screen.getByText('Skipped')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Remove the last set of Pull-up' }));
    expect(stored()?.exercises[2].sets).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Add a set to Pull-up' }));
    expect(stored()?.exercises[2].sets).toHaveLength(3);
  });

  it('swaps just for today', async () => {
    const alert = spyOnAlert();
    resetWorkoutStore([testWorkout()]);
    const mocks = mockWorkoutApi();
    await renderWorkout();

    await fireEvent.press(screen.getByRole('button', { name: 'Swap Barbell Bench Press' }));
    // Same muscle group only: the back exercises aren't offered.
    await fireEvent.press(await screen.findByRole('button', { name: 'Cable Chest Fly' }));
    expect(screen.queryByRole('button', { name: 'Barbell Row' })).toBeNull();
    await act(async () => pressAlertButton(alert, 'Just today'));

    expect(stored()?.exercises[0]).toMatchObject({
      exerciseId: 'ex-fly',
      swappedFromExerciseId: 'ex-bench',
      plannedSets: 4,
    });
    expect(mocks.swapExercise).not.toHaveBeenCalled();
  });

  it('makes a swap permanent, and keeps today’s swap when the program can’t be saved', async () => {
    const alert = spyOnAlert();
    resetWorkoutStore([testWorkout()]);
    const mocks = mockWorkoutApi();
    mocks.swapExercise.mockRejectedValue(
      new ProgramsServiceError("You're offline. Check your connection and try again.", 'network_error')
    );
    await renderWorkout();

    await fireEvent.press(screen.getByRole('button', { name: 'Swap Barbell Bench Press' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'My Machine Press, custom exercise' }));
    await act(async () => pressAlertButton(alert, 'Make permanent'));

    await waitFor(() =>
      expect(mocks.swapExercise).toHaveBeenCalledWith('program', 'slot-bench', 'ex-custom')
    );
    expect(stored()?.exercises[0].exerciseId).toBe('ex-custom');
    expect(
      await screen.findByText(/your program didn’t change\. You're offline/)
    ).toBeOnTheScreen();
  });

  it('ends the workout with a summary and queues it for sync', async () => {
    resetWorkoutStore([testWorkout()]);
    mockWorkoutApi();
    await renderWorkout();

    await fireEvent.changeText(screen.getByLabelText('Barbell Bench Press set 1 weight'), '80');
    await fireEvent.changeText(screen.getByLabelText('Barbell Bench Press set 1 reps'), '8');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Complete Barbell Bench Press set 1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'End workout' }));
    expect(screen.getByLabelText('Sets: 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Exercises: 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Skipped: 2')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
    expect(workoutStore.get('workout-1')).toMatchObject({
      syncState: 'pending',
      workout: { status: 'completed' },
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('discards the workout after a confirmation', async () => {
    const alert = spyOnAlert();
    resetWorkoutStore([testWorkout()]);
    mockWorkoutApi();
    await renderWorkout();

    await fireEvent.press(screen.getByRole('button', { name: 'End workout' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Discard workout' }));
    await act(async () => pressAlertButton(alert, 'Discard'));

    expect(workoutStore.get('workout-1')).toBeNull();
    expect(mockBack).toHaveBeenCalled();
  });

  it('asks whether you forgot to end a workout open for more than 4 hours', async () => {
    resetWorkoutStore([testWorkout({ startedAt: new Date(Date.now() - 5 * 3_600_000).toISOString() })]);
    mockWorkoutApi();
    await renderWorkout();

    expect(screen.getByText('Did you forget to end this workout?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: "I'm still going" }));
    expect(screen.queryByText('Did you forget to end this workout?')).toBeNull();
  });
});
