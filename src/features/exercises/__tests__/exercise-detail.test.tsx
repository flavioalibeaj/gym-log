import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import ExerciseDetailScreen from '@/app/(tabs)/exercises/[id]';
import { exercisesService, ExercisesServiceError } from '@/features/exercises/api';
import {
  createWrapper,
  mockExercisesApi,
  TEST_USER_ID,
  testExercise,
} from '@/features/exercises/test-utils';
import { resetWorkoutStore, testWorkout } from '@/features/workout/test-utils';

const mockBack = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: {
    back: (...args: unknown[]) => mockBack(...args),
    push: (...args: unknown[]) => mockPush(...args),
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
}));

const custom = testExercise({
  id: 'ex-custom',
  name: 'My Machine Press',
  user_id: TEST_USER_ID,
  equipment: 'machine',
});
const premade = testExercise({ id: 'ex-bench', name: 'Barbell Bench Press' });

beforeEach(() => {
  jest.restoreAllMocks();
  mockBack.mockReset();
  mockPush.mockReset();
  resetWorkoutStore();
});

async function renderDetail(exercise = premade, note: string | null = null, inUse = false) {
  const mocks = mockExercisesApi();
  const isInUse = jest.spyOn(exercisesService, 'isInUse').mockResolvedValue(inUse);
  jest.spyOn(exercisesService, 'getExercise').mockResolvedValue(exercise);
  jest.spyOn(exercisesService, 'getNote').mockResolvedValue(note);
  mockParams = { id: exercise.id };
  await render(<ExerciseDetailScreen />, { wrapper: createWrapper() });
  await screen.findByRole('heading', { name: exercise.name });
  return { ...mocks, isInUse };
}

/** Presses a button of the most recent Alert.alert call. */
function pressAlertButton(alert: jest.SpyInstance, text: string) {
  const buttons = alert.mock.calls.at(-1)?.[2] as AlertButton[] | undefined;
  buttons?.find((button) => button.text === text)?.onPress?.();
}

describe('ExerciseDetailScreen', () => {
  it('shows the exercise details and records the view', async () => {
    const mocks = await renderDetail();

    expect(screen.getByText('Chest')).toBeOnTheScreen();
    expect(screen.getByText('Barbell')).toBeOnTheScreen();
    expect(screen.getByText('Weight + reps')).toBeOnTheScreen();
    await waitFor(() =>
      expect(mocks.recordRecentView).toHaveBeenCalledWith(TEST_USER_ID, 'ex-bench')
    );
  });

  it('has no edit or delete for premade exercises', async () => {
    await renderDetail();

    expect(screen.queryByRole('button', { name: 'Edit exercise' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete exercise' })).toBeNull();
  });

  it('opens the edit screen for custom exercises', async () => {
    await renderDetail(custom);

    await fireEvent.press(screen.getByRole('button', { name: 'Edit exercise' }));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/exercises/[id]/edit',
      params: { id: 'ex-custom' },
    });
  });

  it('deletes a custom exercise after confirming', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const remove = jest.spyOn(exercisesService, 'deleteExercise').mockResolvedValue('deleted');
    await renderDetail(custom);

    await fireEvent.press(await screen.findByRole('button', { name: 'Delete exercise' }));
    expect(remove).not.toHaveBeenCalled();
    pressAlertButton(alert, 'Delete');

    await waitFor(() => expect(remove).toHaveBeenCalledWith('ex-custom'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('tells the user when the exercise was archived instead', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(exercisesService, 'deleteExercise').mockResolvedValue('archived');
    await renderDetail(custom);

    await fireEvent.press(await screen.findByRole('button', { name: 'Delete exercise' }));
    pressAlertButton(alert, 'Delete');

    await waitFor(() => expect(alert).toHaveBeenLastCalledWith('Exercise archived', expect.any(String)));
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows a delete error', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest
      .spyOn(exercisesService, 'deleteExercise')
      .mockRejectedValue(
        new ExercisesServiceError('Unable to connect. Check your network and try again.', 'network_error')
      );
    await renderDetail(custom);

    await fireEvent.press(await screen.findByRole('button', { name: 'Delete exercise' }));
    pressAlertButton(alert, 'Delete');

    expect(
      await screen.findByText('Unable to connect. Check your network and try again.')
    ).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('only offers Archive for an exercise used on the server', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const archive = jest
      .spyOn(exercisesService, 'archiveExercise')
      .mockResolvedValue({ ...custom, archived_at: '2026-12-07T10:00:00Z' });
    const remove = jest.spyOn(exercisesService, 'deleteExercise');
    await renderDetail(custom, null, true);

    await fireEvent.press(await screen.findByRole('button', { name: 'Archive exercise' }));
    expect(screen.queryByRole('button', { name: 'Delete exercise' })).toBeNull();
    pressAlertButton(alert, 'Archive');

    await waitFor(() => expect(archive).toHaveBeenCalledWith('ex-custom'));
    expect(remove).not.toHaveBeenCalled();
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
  });

  it('counts a workout on this phone that has not synced as used', async () => {
    const workout = testWorkout();
    workout.exercises[0] = { ...workout.exercises[0], exerciseId: 'ex-custom' };
    resetWorkoutStore([workout]);
    const mocks = await renderDetail(custom);

    expect(await screen.findByRole('button', { name: 'Archive exercise' })).toBeOnTheScreen();
    // The phone already knows, so the server isn't asked.
    expect(mocks.isInUse).not.toHaveBeenCalled();
  });

  it('can neither delete nor archive while the check fails (offline)', async () => {
    mockExercisesApi();
    jest
      .spyOn(exercisesService, 'isInUse')
      .mockRejectedValue(new ExercisesServiceError('offline', 'network_error'));
    jest.spyOn(exercisesService, 'getExercise').mockResolvedValue(custom);
    jest.spyOn(exercisesService, 'getNote').mockResolvedValue(null);
    mockParams = { id: 'ex-custom' };
    await render(<ExerciseDetailScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText(/Connect to the internet to delete or archive it/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Checking whether this exercise is used' })).toBeDisabled();
  });

  it('restores an archived exercise', async () => {
    const archived = { ...custom, archived_at: '2026-12-07T10:00:00Z' };
    const restore = jest.spyOn(exercisesService, 'restoreExercise').mockResolvedValue(custom);
    await renderDetail(archived);

    expect(screen.queryByRole('button', { name: 'Edit exercise' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Restore exercise' }));

    await waitFor(() => expect(restore).toHaveBeenCalledWith('ex-custom'));
    expect(await screen.findByRole('button', { name: 'Edit exercise' })).toBeOnTheScreen();
  });

  it('explains when the name is taken on restore', async () => {
    jest
      .spyOn(exercisesService, 'restoreExercise')
      .mockRejectedValue(new ExercisesServiceError('dup', 'duplicate_name'));
    await renderDetail({ ...custom, archived_at: '2026-12-07T10:00:00Z' });

    await fireEvent.press(screen.getByRole('button', { name: 'Restore exercise' }));

    expect(
      await screen.findByText('You already have an exercise called “My Machine Press”. Rename or archive that one first.')
    ).toBeOnTheScreen();
  });

  it('shows a not-found state', async () => {
    mockExercisesApi();
    jest.spyOn(exercisesService, 'getExercise').mockResolvedValue(null);
    mockParams = { id: 'missing' };
    await render(<ExerciseDetailScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText("This exercise doesn't exist anymore.")).toBeOnTheScreen();
  });
});

describe('ExerciseNoteEditor (on the detail screen)', () => {
  it('loads and saves the note', async () => {
    const save = jest.spyOn(exercisesService, 'saveNote').mockResolvedValue('High bar, wide stance');
    await renderDetail(premade, 'High bar');

    const input = await screen.findByLabelText('Exercise note');
    expect(input.props.value).toBe('High bar');
    expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();

    await fireEvent.changeText(input, 'High bar, wide stance');
    await fireEvent.press(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(TEST_USER_ID, 'ex-bench', 'High bar, wide stance')
    );
    expect(await screen.findByText('Saved')).toBeOnTheScreen();
  });

  it('clears the note when saved empty', async () => {
    const save = jest.spyOn(exercisesService, 'saveNote').mockResolvedValue(null);
    await renderDetail(premade, 'Old tip');

    await fireEvent.changeText(await screen.findByLabelText('Exercise note'), '');
    await fireEvent.press(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(save).toHaveBeenCalledWith(TEST_USER_ID, 'ex-bench', ''));
    expect(await screen.findByText('Saved')).toBeOnTheScreen();
    expect(screen.getByLabelText('Exercise note').props.value).toBe('');
  });

  it('shows a note that is too long as a field error', async () => {
    const save = jest.spyOn(exercisesService, 'saveNote');
    await renderDetail(premade);

    await fireEvent.changeText(await screen.findByLabelText('Exercise note'), 'x'.repeat(5001));
    await fireEvent.press(screen.getByRole('button', { name: 'Save note' }));

    expect(await screen.findByText('Keep the note to 5000 characters or fewer.')).toBeOnTheScreen();
    expect(save).not.toHaveBeenCalled();
  });
});
