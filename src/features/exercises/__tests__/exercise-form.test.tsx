import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import EditExerciseScreen from '@/app/(tabs)/exercises/[id]/edit';
import NewExerciseScreen from '@/app/(tabs)/exercises/new';
import { exercisesService, ExercisesServiceError } from '@/features/exercises/api';
import {
  createWrapper,
  mockExercisesApi,
  TEST_USER_ID,
  testExercise,
} from '@/features/exercises/test-utils';

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    back: (...args: unknown[]) => mockBack(...args),
  },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockReplace.mockReset();
  mockBack.mockReset();
  mockParams = {};
});

async function renderNew(params: Record<string, string> = {}) {
  mockParams = params;
  await render(<NewExerciseScreen />, { wrapper: createWrapper() });
  await screen.findByRole('radio', { name: 'Chest' });
}

describe('NewExerciseScreen', () => {
  it('shows validation errors without calling the API', async () => {
    mockExercisesApi();
    const create = jest.spyOn(exercisesService, 'createExercise');
    await renderNew();

    await fireEvent.press(screen.getByRole('button', { name: 'Create exercise' }));

    expect(await screen.findByText('Enter a name.')).toBeOnTheScreen();
    expect(screen.getByText('Choose a muscle group.')).toBeOnTheScreen();
    expect(create).not.toHaveBeenCalled();
  });

  it('creates the exercise and opens it', async () => {
    mockExercisesApi();
    const create = jest
      .spyOn(exercisesService, 'createExercise')
      .mockResolvedValue(testExercise({ id: 'ex-new', name: 'Hack Squat', user_id: TEST_USER_ID }));
    await renderNew();

    await fireEvent.changeText(screen.getByLabelText('Name'), '  Hack Squat ');
    await fireEvent.press(screen.getByRole('radio', { name: 'Back' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Machine' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Time' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create exercise' }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        name: 'Hack Squat',
        muscleGroupId: 'mg-back',
        equipment: 'machine',
        trackingType: 'time',
      })
    );
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/exercises/[id]',
      params: { id: 'ex-new' },
    });
  });

  it('prefills the name from the search', async () => {
    mockExercisesApi();
    await renderNew({ name: 'Zercher Squat' });

    expect(screen.getByLabelText('Name').props.value).toBe('Zercher Squat');
  });

  it('shows a duplicate name as a field error', async () => {
    mockExercisesApi();
    jest
      .spyOn(exercisesService, 'createExercise')
      .mockRejectedValue(
        new ExercisesServiceError('You already have an exercise with this name.', 'duplicate_name')
      );
    await renderNew({ name: 'My Machine Press' });

    await fireEvent.press(screen.getByRole('radio', { name: 'Chest' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create exercise' }));

    expect(await screen.findByText('You already have an exercise with this name.')).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('EditExerciseScreen', () => {
  const custom = testExercise({
    id: 'ex-custom',
    name: 'My Machine Press',
    user_id: TEST_USER_ID,
    equipment: 'machine',
  });

  it('saves changes and goes back', async () => {
    mockExercisesApi();
    jest.spyOn(exercisesService, 'getExercise').mockResolvedValue(custom);
    const update = jest
      .spyOn(exercisesService, 'updateExercise')
      .mockResolvedValue({ ...custom, name: 'Machine Press' });
    mockParams = { id: 'ex-custom' };
    await render(<EditExerciseScreen />, { wrapper: createWrapper() });

    const name = await screen.findByLabelText('Name');
    expect(name.props.value).toBe('My Machine Press');
    await fireEvent.changeText(name, 'Machine Press');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith('ex-custom', {
        name: 'Machine Press',
        muscleGroupId: 'mg-chest',
        equipment: 'machine',
        trackingType: 'weight_reps',
      })
    );
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows a locked tracking type as a field error', async () => {
    mockExercisesApi();
    jest.spyOn(exercisesService, 'getExercise').mockResolvedValue(custom);
    jest
      .spyOn(exercisesService, 'updateExercise')
      .mockRejectedValue(
        new ExercisesServiceError(
          "You've already logged this exercise, so what you track can't change.",
          'tracking_type_locked'
        )
      );
    mockParams = { id: 'ex-custom' };
    await render(<EditExerciseScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('radio', { name: 'Time' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText("You've already logged this exercise, so what you track can't change.")
    ).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('refuses to edit premade exercises', async () => {
    mockExercisesApi();
    jest
      .spyOn(exercisesService, 'getExercise')
      .mockResolvedValue(testExercise({ id: 'ex-bench', name: 'Barbell Bench Press' }));
    mockParams = { id: 'ex-bench' };
    await render(<EditExerciseScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText("Premade exercises can't be edited.")).toBeOnTheScreen();
  });
});
