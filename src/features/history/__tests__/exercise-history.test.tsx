import { fireEvent, render, screen } from '@testing-library/react-native';

import { ExerciseHistory } from '@/features/history/components/ExerciseHistory';
import {
  createWrapper,
  mockHistoryApi,
  testSession,
  testSet,
} from '@/features/history/test-utils';
import { DEFAULT_PROFILE } from '@/features/profile/api';
import { resetWorkoutStore } from '@/features/workout/test-utils';

const mockPush = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

beforeEach(() => {
  // Only the clock is fake, so React Query's timers keep running.
  jest.useFakeTimers({
    now: new Date('2026-12-20T12:00:00Z'),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
  jest.restoreAllMocks();
  mockPush.mockReset();
  resetWorkoutStore();
});

afterEach(() => {
  jest.useRealTimers();
});

const sessions = [
  // Newest first, like the API.
  testSession({
    id: 'we-2',
    workoutId: 'workout-2',
    startedAt: '2026-12-15T17:00:00+00:00',
    dayName: 'Push B',
    sets: [testSet({ weightKg: 100, reps: 10, failedLastRep: true })],
  }),
  testSession({
    id: 'we-1',
    workoutId: 'workout-1',
    startedAt: '2026-08-01T17:00:00+00:00',
    dayName: 'Push A',
    sets: [testSet({ weightKg: 90, reps: 8, repsUncertain: true })],
  }),
];

async function renderHistory(options: Parameters<typeof mockHistoryApi>[0] = {}) {
  const mocks = mockHistoryApi({ sessions, ...options });
  await render(<ExerciseHistory exerciseId="ex-bench" trackingType="weight_reps" />, {
    wrapper: createWrapper(),
  });
  return mocks;
}

function chart() {
  return screen.getByRole('image');
}

/** The chart measures its width before drawing. */
async function layoutChart() {
  const plot = screen.getByTestId('progress-chart-plot');
  expect(plot.children).toHaveLength(0);
  await fireEvent(plot, 'layout', { nativeEvent: { layout: { width: 300, height: 160 } } });
  expect(screen.getByTestId('progress-chart-plot').children.length).toBeGreaterThan(0);
}

describe('ExerciseHistory', () => {
  it('shows an empty state', async () => {
    await renderHistory({ sessions: [] });
    expect(
      await screen.findByText('No sessions yet. Log this exercise in a workout to see your progress here.')
    ).toBeOnTheScreen();
  });

  it('charts est. 1RM by default, counting a failed set as reps − 1', async () => {
    await renderHistory();

    expect(await screen.findByText('Push B')).toBeOnTheScreen();
    // 100 × 10f → 9 reps → 100 × (1 + 9/30) = 130. 90 × 8 → 114.
    expect(chart().props.accessibilityLabel).toBe(
      'Est. 1RM chart, 2 sessions from Sat, 1 Aug 2026 to Tue, 15 Dec 2026. Latest 130 kg, best 130 kg.'
    );
    expect(screen.getByText('Hollow points include unsure reps (?).', { exact: false })).toBeOnTheScreen();
    // Session list with markers.
    expect(screen.getByText('100 kg × 10f')).toBeOnTheScreen();
    expect(screen.getByText('90 kg × 8?')).toBeOnTheScreen();
    expect(screen.getByText('unsure')).toBeOnTheScreen();
  });

  it('draws the chart once it knows its width', async () => {
    await renderHistory();
    await screen.findByText('Push B');
    await layoutChart();
  });

  it('switches to volume and total reps', async () => {
    await renderHistory();
    await screen.findByText('Push B');

    await fireEvent.press(screen.getByRole('button', { name: 'Chart Volume' }));
    expect(chart().props.accessibilityLabel).toContain('Latest 900 kg, best 900 kg.');

    await fireEvent.press(screen.getByRole('button', { name: 'Chart Total reps' }));
    expect(chart().props.accessibilityLabel).toContain('Latest 9 reps, best 9 reps.');
  });

  it('shows weights in lb when the user chose lb', async () => {
    await renderHistory({ profile: { ...DEFAULT_PROFILE, unit: 'lb' } });
    expect(await screen.findByText('220.46 lb × 10f')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Chart Heaviest' }));
    expect(chart().props.accessibilityLabel).toContain('Latest 220.5 lb');
  });

  it('limits the chart and list to the time range', async () => {
    await renderHistory();
    await screen.findByText('Push B');

    await fireEvent.press(screen.getByRole('button', { name: 'Time range 1M' }));
    expect(chart().props.accessibilityLabel).toContain('1 session');
    expect(screen.queryByText('Push A')).toBeNull();
  });

  it('opens the workout of a session', async () => {
    await renderHistory();
    await fireEvent.press(await screen.findByRole('button', { name: /^Push B/ }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/history/[workoutId]',
      params: { workoutId: 'workout-2' },
    });
  });
});
