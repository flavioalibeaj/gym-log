import { mockAuthProviderApi } from '@/features/auth/test-utils';
import { exercisesService } from '@/features/exercises/api';
import { testExercises } from '@/features/exercises/test-utils';
import {
  historyService,
  type ExerciseSession,
  type HistoryExercise,
  type HistorySet,
  type ProgramHistoryEntry,
  type WorkoutDetail,
  type WorkoutListEntry,
} from '@/features/history/api';
import { DEFAULT_PROFILE, profileService, type Profile } from '@/features/profile/api';

export { createTestQueryClient, createWrapper } from '@/features/auth/test-utils';

export function testSet(overrides: Partial<HistorySet> = {}): HistorySet {
  return {
    id: `set-${overrides.setNumber ?? 1}`,
    setNumber: 1,
    weightKg: 100,
    reps: 8,
    durationSeconds: null,
    distanceM: null,
    rir: null,
    setType: null,
    note: null,
    failedLastRep: false,
    repsUncertain: false,
    ...overrides,
  };
}

export function testHistoryExercise(overrides: Partial<HistoryExercise> = {}): HistoryExercise {
  return {
    id: 'we-bench',
    exerciseId: 'ex-bench',
    exerciseName: 'Barbell Bench Press',
    trackingType: 'weight_reps',
    status: 'done',
    swappedFromExerciseId: null,
    swappedFromName: null,
    plannedSets: 4,
    repMin: 5,
    repMax: 8,
    sets: [testSet()],
    ...overrides,
  };
}

export function testWorkoutEntry(overrides: Partial<WorkoutListEntry> = {}): WorkoutListEntry {
  return {
    id: 'workout-server',
    programId: 'program-1',
    programName: 'My PPL',
    dayName: 'Pull A',
    programWeek: 1,
    startedAt: '2026-12-01T17:00:00+00:00',
    endedAt: '2026-12-01T18:00:00+00:00',
    setCount: 10,
    exerciseCount: 4,
    skippedCount: 0,
    ...overrides,
  };
}

export function testWorkoutDetail(overrides: Partial<WorkoutDetail> = {}): WorkoutDetail {
  return {
    ...testWorkoutEntry(),
    exercises: [testHistoryExercise()],
    ...overrides,
  };
}

export function testProgramEntry(overrides: Partial<ProgramHistoryEntry> = {}): ProgramHistoryEntry {
  return {
    id: 'program-1',
    name: 'My PPL',
    status: 'active',
    start_date: '2026-12-07',
    total_weeks: 8,
    created_at: '2026-12-01T10:00:00+00:00',
    workoutCount: 3,
    ...overrides,
  };
}

export function testSession(overrides: Partial<ExerciseSession> = {}): ExerciseSession {
  return {
    id: 'we-1',
    workoutId: 'workout-1',
    startedAt: '2026-12-01T17:00:00+00:00',
    dayName: 'Push A',
    sets: [testSet()],
    ...overrides,
  };
}

/** Signed-out auth stubs, the history API, exercises and the profile. */
export function mockHistoryApi({
  workouts = [],
  workout = null,
  programs = [],
  sessions = [],
  profile = DEFAULT_PROFILE,
}: {
  workouts?: WorkoutListEntry[];
  workout?: WorkoutDetail | null;
  programs?: ProgramHistoryEntry[];
  sessions?: ExerciseSession[];
  profile?: Profile;
} = {}) {
  mockAuthProviderApi();
  return {
    listWorkouts: jest.spyOn(historyService, 'listWorkouts').mockResolvedValue(workouts),
    getWorkout: jest.spyOn(historyService, 'getWorkout').mockResolvedValue(workout),
    listPrograms: jest.spyOn(historyService, 'listPrograms').mockResolvedValue(programs),
    getExerciseHistory: jest
      .spyOn(historyService, 'getExerciseHistory')
      .mockResolvedValue(sessions),
    listExercises: jest.spyOn(exercisesService, 'listExercises').mockResolvedValue(testExercises),
    getProfile: jest.spyOn(profileService, 'getProfile').mockResolvedValue(profile),
  };
}
