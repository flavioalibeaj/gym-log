import { authService } from '@/features/auth/api';
import { createTestSession, mockAuthProviderApi } from '@/features/auth/test-utils';
import { exercisesService, type Exercise, type MuscleGroup } from '@/features/exercises/api';
import { recentViewsStore, type RecentView } from '@/features/exercises/recent-views';

export { createTestQueryClient, createWrapper } from '@/features/auth/test-utils';

export const TEST_USER_ID = createTestSession().user.id;

export const testMuscleGroups: MuscleGroup[] = [
  { id: 'mg-chest', slug: 'chest', name: 'Chest', sort_order: 1 },
  { id: 'mg-back', slug: 'back', name: 'Back', sort_order: 2 },
];

export function testExercise(overrides: Partial<Exercise> & Pick<Exercise, 'id' | 'name'>): Exercise {
  return {
    user_id: null,
    muscle_group_id: 'mg-chest',
    equipment: 'barbell',
    tracking_type: 'weight_reps',
    archived_at: null,
    ...overrides,
  };
}

export const testExercises: Exercise[] = [
  testExercise({ id: 'ex-bench', name: 'Barbell Bench Press' }),
  testExercise({ id: 'ex-fly', name: 'Cable Chest Fly', equipment: 'cable' }),
  testExercise({ id: 'ex-pullup', name: 'Pull-up', muscle_group_id: 'mg-back', equipment: 'bodyweight' }),
  testExercise({ id: 'ex-row', name: 'Barbell Row', muscle_group_id: 'mg-back' }),
  testExercise({
    id: 'ex-custom',
    name: 'My Machine Press',
    user_id: TEST_USER_ID,
    equipment: 'machine',
  }),
];

type LibraryMocks = {
  exercises?: Exercise[];
  recentlyUsed?: Awaited<ReturnType<typeof exercisesService.listRecentlyUsed>>;
  recentViews?: RecentView[];
};

/** Signed-in auth plus the exercises API, with sensible defaults. */
export function mockExercisesApi({
  exercises = testExercises,
  recentlyUsed = [],
  recentViews = [],
}: LibraryMocks = {}) {
  mockAuthProviderApi();
  jest.spyOn(authService, 'getSession').mockResolvedValue(createTestSession());

  return {
    listMuscleGroups: jest
      .spyOn(exercisesService, 'listMuscleGroups')
      .mockResolvedValue(testMuscleGroups),
    listExercises: jest.spyOn(exercisesService, 'listExercises').mockResolvedValue(exercises),
    listRecentlyUsed: jest
      .spyOn(exercisesService, 'listRecentlyUsed')
      .mockResolvedValue(recentlyUsed),
    readRecentViews: jest.spyOn(recentViewsStore, 'read').mockReturnValue(recentViews),
    recordRecentView: jest.spyOn(recentViewsStore, 'record').mockReturnValue(recentViews),
  };
}
