import { dashboardService, type LastSession } from '@/features/dashboard/api';
import type { LoggedWorkout } from '@/features/dashboard/today';
import type { Program } from '@/features/programs/api';
import { mockProgramsApi, testProgram } from '@/features/programs/test-utils';

export { createTestQueryClient, createWrapper } from '@/features/auth/test-utils';
export { pressAlertButton, spyOnAlert, testDays, testProgram } from '@/features/programs/test-utils';

export function testLastSession(overrides: Partial<LastSession> = {}): LastSession {
  return {
    id: 'workout-1',
    dayName: 'Push A',
    startedAt: '2026-12-06T17:00:00',
    endedAt: '2026-12-06T18:05:00',
    setCount: 12,
    ...overrides,
  };
}

/** Signed-in auth, the programs API and the dashboard API, with sensible defaults. */
export function mockDashboardApi({
  active = testProgram(),
  weekWorkouts = [],
  lastProgramWorkout = null,
  lastSession = null,
  skippedDayIds = [],
}: {
  active?: Program | null;
  weekWorkouts?: LoggedWorkout[];
  lastProgramWorkout?: LoggedWorkout | null;
  lastSession?: LastSession | null;
  skippedDayIds?: string[];
} = {}) {
  const programs = mockProgramsApi({ active });
  return {
    ...programs,
    listWeekWorkouts: jest.spyOn(dashboardService, 'listWeekWorkouts').mockResolvedValue(weekWorkouts),
    getLastProgramWorkout: jest
      .spyOn(dashboardService, 'getLastProgramWorkout')
      .mockResolvedValue(lastProgramWorkout),
    getLastSession: jest.spyOn(dashboardService, 'getLastSession').mockResolvedValue(lastSession),
    listSkippedDayIds: jest
      .spyOn(dashboardService, 'listSkippedDayIds')
      .mockResolvedValue(skippedDayIds),
    skipDay: jest.spyOn(dashboardService, 'skipDay').mockResolvedValue(),
    finishProgram: jest.spyOn(dashboardService, 'finishProgram').mockResolvedValue(),
  };
}
