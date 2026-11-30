import { fireEvent, render, screen } from '@testing-library/react-native';

import { exercisesService } from '@/features/exercises/api';
import { createWrapper, mockExercisesApi } from '@/features/exercises/test-utils';
import { SwapExerciseSheet } from '@/features/workout/components/SwapExerciseSheet';
import { testWorkout } from '@/features/workout/test-utils';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));

beforeEach(() => {
  jest.restoreAllMocks();
});

describe('SwapExerciseSheet', () => {
  it('offers a retry when the exercises fail to load', async () => {
    const mocks = mockExercisesApi();
    mocks.listExercises.mockRejectedValueOnce(new Error('network'));
    const exercise = testWorkout().exercises[0];

    await render(<SwapExerciseSheet exercise={exercise} onChoose={jest.fn()} onClose={jest.fn()} />, {
      wrapper: createWrapper(),
    });

    expect(await screen.findByText(/Couldn’t load the exercises/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Cable Chest Fly')).toBeOnTheScreen();
    expect(exercisesService.listExercises).toHaveBeenCalledTimes(2);
  });
});
