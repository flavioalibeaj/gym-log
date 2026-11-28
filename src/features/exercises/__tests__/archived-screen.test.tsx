import { fireEvent, render, screen } from '@testing-library/react-native';

import ArchivedExercisesScreen from '@/app/(tabs)/exercises/archived';
import { exercisesService } from '@/features/exercises/api';
import {
  createWrapper,
  mockExercisesApi,
  TEST_USER_ID,
  testExercise,
} from '@/features/exercises/test-utils';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
});

describe('ArchivedExercisesScreen', () => {
  it('lists archived exercises and opens one to restore it', async () => {
    mockExercisesApi();
    jest.spyOn(exercisesService, 'listArchivedExercises').mockResolvedValue([
      testExercise({ id: 'ex-old', name: 'Old Press', user_id: TEST_USER_ID, archived_at: '2026-12-01T00:00:00Z' }),
    ]);
    await render(<ArchivedExercisesScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Old Press, custom exercise' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercises/[id]', params: { id: 'ex-old' } });
  });

  it('shows an empty state', async () => {
    mockExercisesApi();
    jest.spyOn(exercisesService, 'listArchivedExercises').mockResolvedValue([]);
    await render(<ArchivedExercisesScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText('No archived exercises.')).toBeOnTheScreen();
  });
});
