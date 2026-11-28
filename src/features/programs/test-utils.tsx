import { Alert, type AlertButton } from 'react-native';

import { authService } from '@/features/auth/api';
import { createTestSession, mockAuthProviderApi } from '@/features/auth/test-utils';
import {
  planService,
  programsService,
  splitsService,
  type PlanDay,
  type PlanExercise,
  type Program,
  type ProgramSummary,
  type Split,
  type SplitSummary,
} from '@/features/programs/api';

export { createTestQueryClient, createWrapper } from '@/features/auth/test-utils';

export const TEST_USER_ID = createTestSession().user.id;

export function testSlot(overrides: Partial<PlanExercise> & Pick<PlanExercise, 'id'>): PlanExercise {
  return {
    exerciseId: 'ex-bench',
    exerciseName: 'Barbell Bench Press',
    muscleGroupId: 'mg-chest',
    position: 0,
    sets: 3,
    repMin: 8,
    repMax: 12,
    restSeconds: 90,
    setProgression: null,
    ...overrides,
  };
}

export const testDays: PlanDay[] = [
  {
    id: 'day-a',
    position: 0,
    name: 'Push A',
    weekday: 1,
    exercises: [
      testSlot({ id: 'slot-bench', position: 0, sets: 4, repMin: 5, repMax: 8, restSeconds: 150 }),
      testSlot({
        id: 'slot-fly',
        position: 1,
        exerciseId: 'ex-fly',
        exerciseName: 'Cable Chest Fly',
        repMin: 12,
        repMax: 15,
        restSeconds: 75,
        setProgression: [
          { from_week: 1, sets: 3 },
          { from_week: 4, sets: 4 },
        ],
      }),
      testSlot({
        id: 'slot-pullup',
        position: 2,
        exerciseId: 'ex-pullup',
        exerciseName: 'Pull-up',
        muscleGroupId: 'mg-back',
      }),
    ],
  },
  {
    id: 'day-b',
    position: 1,
    name: 'Pull A',
    weekday: 2,
    exercises: [
      testSlot({
        id: 'slot-row',
        exerciseId: 'ex-row',
        exerciseName: 'Barbell Row',
        muscleGroupId: 'mg-back',
      }),
    ],
  },
];

export function testSplit(overrides: Partial<Split> = {}): Split {
  return {
    id: 'split-ppl',
    user_id: null,
    slug: 'ppl',
    name: 'Push/Pull/Legs',
    description: 'Six days.',
    default_weeks: 8,
    days: testDays,
    ...overrides,
  };
}

export function testSplitSummary(overrides: Partial<SplitSummary> = {}): SplitSummary {
  return {
    id: 'split-ppl',
    user_id: null,
    slug: 'ppl',
    name: 'Push/Pull/Legs',
    description: 'Six days.',
    default_weeks: 8,
    dayCount: 6,
    ...overrides,
  };
}

export function testProgramSummary(overrides: Partial<ProgramSummary> = {}): ProgramSummary {
  return {
    id: 'program-1',
    template_id: 'split-ppl',
    name: 'My PPL',
    status: 'active',
    schedule_mode: 'fixed_weekdays',
    total_weeks: 8,
    start_date: '2026-12-07',
    notes: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export function testProgram(overrides: Partial<Program> = {}): Program {
  return { ...testProgramSummary(overrides), days: testDays, ...overrides };
}

/** Signed-in auth plus the programs API, with sensible defaults. */
export function mockProgramsApi({
  programs = [testProgramSummary()],
  active = testProgram(),
  program = testProgram(),
  split = testSplit(),
  splits = [testSplitSummary()],
}: {
  programs?: ProgramSummary[];
  active?: Program | null;
  program?: Program | null;
  split?: Split | null;
  splits?: SplitSummary[];
} = {}) {
  mockAuthProviderApi();
  jest.spyOn(authService, 'getSession').mockResolvedValue(createTestSession());

  return {
    listPrograms: jest.spyOn(programsService, 'listPrograms').mockResolvedValue(programs),
    getActiveProgram: jest.spyOn(programsService, 'getActiveProgram').mockResolvedValue(active),
    getProgram: jest.spyOn(programsService, 'getProgram').mockResolvedValue(program),
    getSplit: jest.spyOn(splitsService, 'getSplit').mockResolvedValue(split),
    listSplits: jest.spyOn(splitsService, 'listSplits').mockResolvedValue(splits),
    startProgram: jest.spyOn(programsService, 'startProgram').mockResolvedValue('program-new'),
    revertProgram: jest.spyOn(programsService, 'revertProgram').mockResolvedValue(),
    duplicateProgram: jest
      .spyOn(programsService, 'duplicateProgram')
      .mockResolvedValue('program-copy'),
    activateProgram: jest.spyOn(programsService, 'activateProgram').mockResolvedValue(),
    setTotalWeeks: jest.spyOn(programsService, 'setTotalWeeks').mockResolvedValue(),
    deleteProgram: jest.spyOn(programsService, 'deleteProgram').mockResolvedValue(),
    setSchedule: jest.spyOn(programsService, 'setSchedule').mockResolvedValue(),
    addDay: jest.spyOn(splitsService, 'addDay').mockResolvedValue('day-new'),
    removeDay: jest.spyOn(splitsService, 'removeDay').mockResolvedValue(),
    reorderDays: jest.spyOn(planService, 'reorderDays').mockResolvedValue(),
    addExercise: jest.spyOn(planService, 'addExercise').mockResolvedValue(),
    updateExercise: jest.spyOn(planService, 'updateExercise').mockResolvedValue(),
    swapExercise: jest.spyOn(planService, 'swapExercise').mockResolvedValue(),
    removeExercise: jest.spyOn(planService, 'removeExercise').mockResolvedValue(),
    reorderExercises: jest.spyOn(planService, 'reorderExercises').mockResolvedValue(),
  };
}

/** Presses a button of the most recent Alert.alert call. */
export function pressAlertButton(alert: jest.SpyInstance, text: string) {
  const buttons = alert.mock.calls.at(-1)?.[2] as AlertButton[] | undefined;
  const button = buttons?.find((item) => item.text === text);
  if (!button) throw new Error(`No alert button “${text}”`);
  button.onPress?.();
}

export function spyOnAlert() {
  return jest.spyOn(Alert, 'alert').mockImplementation(() => {});
}
