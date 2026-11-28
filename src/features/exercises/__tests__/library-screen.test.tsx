import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import ExerciseLibraryScreen from '@/app/(tabs)/exercises';
import { ExercisesServiceError } from '@/features/exercises/api';
import { createWrapper, mockExercisesApi } from '@/features/exercises/test-utils';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
});

async function renderLibrary() {
  await render(<ExerciseLibraryScreen />, { wrapper: createWrapper() });
  await screen.findByText('Barbell Bench Press');
}

const exerciseButton = (name: string) => screen.queryByRole('button', { name });

describe('ExerciseLibraryScreen', () => {
  it('shows a loading state while the exercises load', async () => {
    const mocks = mockExercisesApi();
    mocks.listExercises.mockReturnValue(new Promise(() => {}));
    await render(<ExerciseLibraryScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText('Loading exercises…')).toBeOnTheScreen();
  });

  it('shows the exercises grouped by muscle group', async () => {
    mockExercisesApi();
    await render(<ExerciseLibraryScreen />, { wrapper: createWrapper() });

    expect(await screen.findByRole('header', { name: 'Chest' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Back' })).toBeOnTheScreen();
    expect(exerciseButton('Pull-up')).toBeOnTheScreen();
    expect(exerciseButton('My Machine Press, custom exercise')).toBeOnTheScreen();
  });

  it('narrows the list as you search', async () => {
    mockExercisesApi();
    await renderLibrary();

    await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'pull up');

    expect(exerciseButton('Pull-up')).toBeOnTheScreen();
    expect(exerciseButton('Barbell Bench Press')).toBeNull();
  });

  it('filters by muscle group and clears the filter with All', async () => {
    mockExercisesApi();
    await renderLibrary();

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(exerciseButton('Barbell Row')).toBeOnTheScreen();
    expect(exerciseButton('Barbell Bench Press')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'All muscle groups' }));
    expect(exerciseButton('Barbell Bench Press')).toBeOnTheScreen();
  });

  it('shows recently used exercises, merging logged and viewed ones', async () => {
    mockExercisesApi({
      recentlyUsed: [{ exerciseId: 'ex-row', lastUsedAt: '2026-11-20T10:00:00Z' }],
      recentViews: [{ exerciseId: 'ex-fly', viewedAt: '2026-11-27T10:00:00Z' }],
    });
    await render(<ExerciseLibraryScreen />, { wrapper: createWrapper() });

    expect(await screen.findByRole('header', { name: 'Recently used' })).toBeOnTheScreen();
    // The list is virtualized, so only check the first rows: the recent
    // section comes first, newest first, then the Chest group.
    const firstRows = () =>
      screen
        .getAllByRole('button')
        .filter((button) => button.props.accessibilityHint === 'Opens the exercise')
        .map((button) => button.props.accessibilityLabel)
        .slice(0, 3);
    // The logged list arrives separately from the on-device views.
    await waitFor(() =>
      expect(firstRows()).toEqual(['Cable Chest Fly', 'Barbell Row', 'Barbell Bench Press'])
    );
  });

  it('hides the recent section while searching', async () => {
    mockExercisesApi({
      recentViews: [{ exerciseId: 'ex-fly', viewedAt: '2026-11-27T10:00:00Z' }],
    });
    await render(<ExerciseLibraryScreen />, { wrapper: createWrapper() });
    expect(await screen.findByRole('header', { name: 'Recently used' })).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'fly');

    expect(screen.queryByRole('header', { name: 'Recently used' })).toBeNull();
  });

  it('opens an exercise when tapped', async () => {
    mockExercisesApi();
    await renderLibrary();

    await fireEvent.press(screen.getByRole('button', { name: 'Pull-up' }));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/exercises/[id]',
      params: { id: 'ex-pullup' },
    });
  });

  it('offers to create the searched name when nothing matches', async () => {
    mockExercisesApi();
    await renderLibrary();

    await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'Zercher Squat');
    expect(screen.getByText('No exercises match “Zercher Squat”.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Create Zercher Squat' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/exercises/new',
      params: { name: 'Zercher Squat' },
    });
  });

  it('shows an error with a retry', async () => {
    const mocks = mockExercisesApi();
    mocks.listExercises.mockRejectedValueOnce(new ExercisesServiceError('Unable to load exercises.'));
    await render(<ExerciseLibraryScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText("Couldn't load the exercises.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Barbell Bench Press')).toBeOnTheScreen();
  });

  it('shows an empty state when there are no exercises', async () => {
    mockExercisesApi({ exercises: [] });
    await render(<ExerciseLibraryScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText('No exercises yet.')).toBeOnTheScreen();
    const empty = screen.getByRole('button', { name: 'Create an exercise' });
    expect(within(empty).getByText('Create an exercise')).toBeOnTheScreen();
  });
});
