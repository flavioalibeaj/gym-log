import { exercisesService } from '@/features/exercises/api';
import { testExercises, testMuscleGroups } from '@/features/exercises/test-utils';
import { DEFAULT_PROFILE, profileService, type Profile } from '@/features/profile/api';
import type { Program } from '@/features/programs/api';
import { mockProgramsApi, testDays, testProgram, TEST_USER_ID } from '@/features/programs/test-utils';
import { workoutService } from '@/features/workout/api';
import { createMemoryWorkoutDb } from '@/features/workout/local-db';
import type { LocalWorkout } from '@/features/workout/schemas';
import { createWorkout, type LastTimeMap } from '@/features/workout/session';
import { workoutStore } from '@/features/workout/store';

export { createTestQueryClient, createWrapper } from '@/features/auth/test-utils';
export { pressAlertButton, spyOnAlert, testDays, testProgram, TEST_USER_ID } from '@/features/programs/test-utils';

/** Predictable ids: "id-1", "id-2", … */
export function idSequence(prefix = 'id') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

/** A workout of Push A (week 1) from the test program, as created on the device. */
export function testWorkout(overrides: Partial<LocalWorkout> = {}, lastTime: LastTimeMap = {}): LocalWorkout {
  return {
    ...createWorkout({
      id: 'workout-1',
      userId: TEST_USER_ID,
      programId: 'program-1',
      day: testDays[0],
      week: 1,
      exercises: testExercises,
      lastTime,
      now: '2026-12-07T17:00:00.000Z',
      newId: idSequence(),
    }),
    ...overrides,
  };
}

/** A fresh in-memory workout database for the test user. */
export function resetWorkoutStore(workouts: LocalWorkout[] = []) {
  const db = createMemoryWorkoutDb();
  workoutStore.reset(db, TEST_USER_ID);
  workouts.forEach((workout) => workoutStore.put(workout));
  return db;
}

/** Signed-in auth, programs, exercises, profile and the workout API. */
export function mockWorkoutApi({
  active = testProgram(),
  lastSets = {},
  notes = {},
  profile = DEFAULT_PROFILE,
}: {
  active?: Program | null;
  lastSets?: LastTimeMap;
  notes?: Record<string, string>;
  profile?: Profile;
} = {}) {
  const programs = mockProgramsApi({ active });
  return {
    ...programs,
    listExercises: jest.spyOn(exercisesService, 'listExercises').mockResolvedValue(testExercises),
    listMuscleGroups: jest
      .spyOn(exercisesService, 'listMuscleGroups')
      .mockResolvedValue(testMuscleGroups),
    listNotes: jest.spyOn(exercisesService, 'listNotes').mockResolvedValue(notes),
    getProfile: jest.spyOn(profileService, 'getProfile').mockResolvedValue(profile),
    getProgramLastSets: jest.spyOn(workoutService, 'getProgramLastSets').mockResolvedValue(lastSets),
    syncWorkout: jest.spyOn(workoutService, 'syncWorkout').mockResolvedValue(),
  };
}
