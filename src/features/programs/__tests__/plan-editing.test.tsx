import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import EditSplitScreen from '@/app/(tabs)/program/splits/[templateId]/edit';
import ChooseSplitScreen from '@/app/(tabs)/program/splits';
import DayScreen from '@/app/(tabs)/program/day';
import PickExerciseScreen from '@/app/(tabs)/program/pick-exercise';
import SlotScreen from '@/app/(tabs)/program/slot';
import { exercisesService } from '@/features/exercises/api';
import { testExercises, testMuscleGroups } from '@/features/exercises/test-utils';
import { planService, splitsService } from '@/features/programs/api';
import {
  createWrapper,
  mockProgramsApi,
  pressAlertButton,
  spyOnAlert,
  TEST_USER_ID,
  testSplit,
  testSplitSummary,
} from '@/features/programs/test-utils';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: (...args: unknown[]) => mockBack(...args),
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
}));

const programDay = { kind: 'program', planId: 'program-1', dayId: 'day-a' };

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
  mockBack.mockReset();
});

function exerciseOrder() {
  return screen
    .getAllByRole('button', { name: /^Edit / })
    .map((button) => button.props.accessibilityLabel as string);
}

describe('DayScreen (program)', () => {
  async function renderDay() {
    const mocks = mockProgramsApi();
    mockParams = programDay;
    await render(<DayScreen />, { wrapper: createWrapper() });
    await screen.findByText('Cable Chest Fly');
    return mocks;
  }

  it('moves an exercise right away and saves the new order', async () => {
    const mocks = await renderDay();
    // Still saving: the screen already shows the new order.
    mocks.reorderExercises.mockReturnValue(new Promise(() => {}));

    await fireEvent.press(screen.getByRole('button', { name: 'Move Barbell Bench Press down' }));

    await waitFor(() => expect(exerciseOrder()[0]).toBe('Edit Cable Chest Fly'));
    expect(exerciseOrder()).toEqual([
      'Edit Cable Chest Fly',
      'Edit Barbell Bench Press',
      'Edit Pull-up',
    ]);
    await waitFor(() =>
      expect(mocks.reorderExercises).toHaveBeenCalledWith('program', 'day-a', [
        'slot-fly',
        'slot-bench',
        'slot-pullup',
      ])
    );
    expect(screen.getByRole('button', { name: 'Move Cable Chest Fly up' })).toBeDisabled();
  });

  it('rolls the order back when saving fails', async () => {
    const mocks = await renderDay();
    mocks.reorderExercises.mockRejectedValue(new Error('offline'));

    await fireEvent.press(screen.getByRole('button', { name: 'Move Barbell Bench Press down' }));

    expect(await screen.findByText('Unable to reorder the exercises. Try again.')).toBeOnTheScreen();
    expect(exerciseOrder()[0]).toBe('Edit Barbell Bench Press');
  });

  it('removes an exercise after confirmation', async () => {
    const alert = spyOnAlert();
    const mocks = await renderDay();

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Pull-up' }));
    expect(mocks.removeExercise).not.toHaveBeenCalled();
    pressAlertButton(alert, 'Remove');

    await waitFor(() => expect(mocks.removeExercise).toHaveBeenCalledWith('program', 'slot-pullup'));
  });

  it('opens swap, add and edit', async () => {
    await renderDay();

    await fireEvent.press(screen.getByRole('button', { name: 'Swap Barbell Bench Press' }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/program/pick-exercise',
      params: { ...programDay, mode: 'swap', slotId: 'slot-bench' },
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Add exercise' }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/program/pick-exercise',
      params: { ...programDay, mode: 'add' },
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Edit Cable Chest Fly' }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/program/slot',
      params: { ...programDay, slotId: 'slot-fly' },
    });
  });

  it('renames the day', async () => {
    const rename = jest.spyOn(planService, 'renameDay').mockResolvedValue();
    await renderDay();

    await fireEvent.changeText(screen.getByLabelText('Day name'), 'Chest Day');
    await fireEvent.press(screen.getByRole('button', { name: 'Save day name' }));

    await waitFor(() => expect(rename).toHaveBeenCalledWith('program', 'day-a', 'Chest Day'));
  });

  it('rejects bad route params', async () => {
    mockProgramsApi();
    mockParams = { kind: 'workout', planId: 'x', dayId: 'y' };
    await render(<DayScreen />, { wrapper: createWrapper() });

    expect(screen.getByText("This day doesn't exist anymore.")).toBeOnTheScreen();
  });
});

describe('PickExerciseScreen', () => {
  function mockExercises() {
    jest.spyOn(exercisesService, 'listExercises').mockResolvedValue(testExercises);
    jest.spyOn(exercisesService, 'listMuscleGroups').mockResolvedValue(testMuscleGroups);
  }

  it('swaps within the same muscle group', async () => {
    const mocks = mockProgramsApi();
    mockExercises();
    mockParams = { ...programDay, mode: 'swap', slotId: 'slot-bench' };
    await render(<PickExerciseScreen />, { wrapper: createWrapper() });

    await screen.findByRole('button', { name: 'Cable Chest Fly' });
    expect(screen.queryByRole('button', { name: 'Barbell Bench Press' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pull-up' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Cable Chest Fly' }));

    await waitFor(() =>
      expect(mocks.swapExercise).toHaveBeenCalledWith('program', 'slot-bench', 'ex-fly')
    );
    expect(mockBack).toHaveBeenCalled();
  });

  it('adds an exercise at the end of the day', async () => {
    const mocks = mockProgramsApi();
    mockExercises();
    mockParams = { ...programDay, mode: 'add' };
    await render(<PickExerciseScreen />, { wrapper: createWrapper() });

    await fireEvent.changeText(await screen.findByLabelText('Search exercises'), 'row');
    await fireEvent.press(screen.getByRole('button', { name: 'Barbell Row' }));

    await waitFor(() =>
      expect(mocks.addExercise).toHaveBeenCalledWith(
        'program',
        'day-a',
        'ex-row',
        3,
        expect.objectContaining({ sets: 3, repMin: 8, repMax: 12, restSeconds: 90 })
      )
    );
    expect(mockBack).toHaveBeenCalled();
  });
});

describe('SlotScreen', () => {
  async function renderSlot() {
    const mocks = mockProgramsApi();
    mockParams = { ...programDay, slotId: 'slot-fly' };
    await render(<SlotScreen />, { wrapper: createWrapper() });
    await screen.findByLabelText('Step 2 from week');
    return mocks;
  }

  it('shows field errors and does not save invalid values', async () => {
    const mocks = await renderSlot();

    await fireEvent.changeText(screen.getByLabelText('Max reps'), '5');
    await fireEvent.changeText(screen.getByLabelText('Step 2 from week'), '1');
    await fireEvent.press(screen.getByRole('button', { name: 'Save exercise' }));

    expect(await screen.findByText('The maximum must be at least the minimum.')).toBeOnTheScreen();
    expect(screen.getByText('Each step must start in a later week.')).toBeOnTheScreen();
    expect(mocks.updateExercise).not.toHaveBeenCalled();
  });

  it('saves sets, reps, rest and progression', async () => {
    const mocks = await renderSlot();

    await fireEvent.changeText(screen.getByLabelText('Rest (seconds)'), '60');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove progression step 1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save exercise' }));

    await waitFor(() =>
      expect(mocks.updateExercise).toHaveBeenCalledWith('program', 'slot-fly', {
        sets: 3,
        repMin: 12,
        repMax: 15,
        restSeconds: 60,
        setProgression: [{ from_week: 4, sets: 4 }],
      })
    );
    expect(mockBack).toHaveBeenCalled();
  });
});

describe('Custom splits', () => {
  it('lists premade and own splits', async () => {
    mockProgramsApi({ splits: [testSplitSummary()] });
    await render(<ChooseSplitScreen />, { wrapper: createWrapper() });

    expect(await screen.findByRole('button', { name: 'Push/Pull/Legs' })).toBeOnTheScreen();
    expect(screen.getByText(/You haven.t built a split yet/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'New split' }));
    expect(mockPush).toHaveBeenCalledWith('/program/splits/new');
  });

  it('shows an error when splits fail to load', async () => {
    const mocks = mockProgramsApi();
    mocks.listSplits.mockRejectedValue(new Error('boom'));
    await render(<ChooseSplitScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText("Couldn't load the splits.")).toBeOnTheScreen();
  });

  it('adds and removes days in the builder', async () => {
    const alert = spyOnAlert();
    const mocks = mockProgramsApi({ split: testSplit({ id: 'split-own', user_id: TEST_USER_ID }) });
    mockParams = { templateId: 'split-own' };
    await render(<EditSplitScreen />, { wrapper: createWrapper() });

    await fireEvent.press(await screen.findByRole('button', { name: 'Add day' }));
    await waitFor(() => expect(mocks.addDay).toHaveBeenCalledWith('split-own', 2, 'Day 3'));

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Pull A' }));
    pressAlertButton(alert, 'Remove');
    await waitFor(() => expect(mocks.removeDay).toHaveBeenCalledWith('day-b'));

    await fireEvent.press(screen.getByRole('button', { name: 'Move Pull A up' }));
    await waitFor(() =>
      expect(mocks.reorderDays).toHaveBeenCalledWith('split', 'split-own', ['day-b', 'day-a'])
    );
  });

  it("doesn't let premade splits be edited", async () => {
    mockProgramsApi({ split: testSplit() });
    mockParams = { templateId: 'split-ppl' };
    await render(<EditSplitScreen />, { wrapper: createWrapper() });

    expect(await screen.findByText(/Premade splits can't be changed/)).toBeOnTheScreen();
  });

  it('sets a suggested weekday on a split day', async () => {
    const setWeekday = jest.spyOn(splitsService, 'setDefaultWeekday').mockResolvedValue();
    mockProgramsApi({ split: testSplit({ id: 'split-own', user_id: TEST_USER_ID }) });
    mockParams = { kind: 'split', planId: 'split-own', dayId: 'day-a' };
    await render(<DayScreen />, { wrapper: createWrapper() });

    const picker = await screen.findByText('Suggested weekday');
    expect(picker).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Push A on Wednesday' }));
    await waitFor(() => expect(setWeekday).toHaveBeenCalledWith('day-a', 3));

    // Tapping the selected weekday clears it.
    await fireEvent.press(screen.getByRole('radio', { name: 'Push A on Monday' }));
    await waitFor(() => expect(setWeekday).toHaveBeenLastCalledWith('day-a', null));
  });
});
