import {
  chartPoints,
  estimatedOneRepMax,
  inTimeRange,
  metricsFor,
  sessionValue,
} from '@/features/history/metrics';
import { testSession, testSet } from '@/features/history/test-utils';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('estimatedOneRepMax (Epley)', () => {
  it('is weight × (1 + reps / 30), and the weight itself for one rep', () => {
    expect(estimatedOneRepMax(100, 10)).toBeCloseTo(133.33, 2);
    expect(estimatedOneRepMax(100, 1)).toBe(100);
    expect(estimatedOneRepMax(100, 0)).toBeNull();
  });
});

describe('sessionValue', () => {
  it('counts a failed set as reps − 1 for e1RM, volume and reps', () => {
    const sets = [testSet({ weightKg: 100, reps: 10, failedLastRep: true })];

    expect(sessionValue(sets, 'e1rm')?.value).toBeCloseTo(130, 5); // 100 × (1 + 9/30)
    expect(sessionValue(sets, 'volume')?.value).toBe(900);
    expect(sessionValue(sets, 'reps')?.value).toBe(9);
    // The heaviest weight doesn't depend on reps.
    expect(sessionValue(sets, 'weight')?.value).toBe(100);
  });

  it('a failed single gives no e1RM (0 completed reps)', () => {
    const sets = [testSet({ weightKg: 140, reps: 1, failedLastRep: true })];
    expect(sessionValue(sets, 'e1rm')).toBeNull();
    expect(sessionValue(sets, 'volume')?.value).toBe(0);
  });

  it('uses the best set for e1RM and the heaviest weight, and sums volume and reps', () => {
    const sets = [
      testSet({ setNumber: 1, weightKg: 100, reps: 8 }),
      testSet({ setNumber: 2, weightKg: 110, reps: 3 }),
      testSet({ setNumber: 3, weightKg: 90, reps: 12 }),
    ];
    expect(sessionValue(sets, 'e1rm')?.value).toBeCloseTo(126.67, 2); // 100 × (1 + 8/30)
    expect(sessionValue(sets, 'weight')?.value).toBe(110);
    expect(sessionValue(sets, 'volume')?.value).toBe(800 + 330 + 1080);
    expect(sessionValue(sets, 'reps')?.value).toBe(23);
  });

  it('is hollow when the set behind a best-set point is unsure', () => {
    const sets = [
      testSet({ setNumber: 1, weightKg: 100, reps: 8, repsUncertain: true }),
      testSet({ setNumber: 2, weightKg: 80, reps: 8 }),
    ];
    expect(sessionValue(sets, 'weight')).toEqual({ value: 100, hollow: true });
    expect(sessionValue(sets, 'e1rm')?.hollow).toBe(true);
  });

  it('is filled when an unsure set is not the best one', () => {
    const sets = [
      testSet({ setNumber: 1, weightKg: 100, reps: 8 }),
      testSet({ setNumber: 2, weightKg: 80, reps: 8, repsUncertain: true }),
    ];
    expect(sessionValue(sets, 'weight')?.hollow).toBe(false);
    expect(sessionValue(sets, 'e1rm')?.hollow).toBe(false);
  });

  it('prefers a sure set on a tie', () => {
    const sets = [
      testSet({ setNumber: 1, weightKg: 100, reps: 8, repsUncertain: true }),
      testSet({ setNumber: 2, weightKg: 100, reps: 6 }),
    ];
    expect(sessionValue(sets, 'weight')).toEqual({ value: 100, hollow: false });
  });

  it('is hollow for totals when any set is unsure', () => {
    const sets = [
      testSet({ setNumber: 1, weightKg: 100, reps: 8 }),
      testSet({ setNumber: 2, weightKg: 80, reps: 8, repsUncertain: true }),
    ];
    expect(sessionValue(sets, 'volume')?.hollow).toBe(true);
    expect(sessionValue(sets, 'reps')?.hollow).toBe(true);
  });

  it('handles time and distance sets', () => {
    const sets = [
      testSet({ setNumber: 1, weightKg: null, reps: null, durationSeconds: 45, distanceM: 1000 }),
      testSet({ setNumber: 2, weightKg: null, reps: null, durationSeconds: 60, distanceM: 1500 }),
    ];
    expect(sessionValue(sets, 'duration')).toEqual({ value: 60, hollow: false });
    expect(sessionValue(sets, 'distance')).toEqual({ value: 2500, hollow: false });
  });

  it('returns null without a usable set', () => {
    const sets = [testSet({ weightKg: null, reps: 10 })];
    expect(sessionValue(sets, 'weight')).toBeNull();
    expect(sessionValue(sets, 'e1rm')).toBeNull();
    expect(sessionValue(sets, 'reps')?.value).toBe(10);
  });
});

describe('metricsFor', () => {
  it('matches the tracking type, default first', () => {
    expect(metricsFor('weight_reps')).toEqual(['e1rm', 'weight', 'volume', 'reps']);
    expect(metricsFor('bodyweight_reps')).toEqual(['reps', 'weight']);
    expect(metricsFor('assisted_reps')).toEqual(['reps', 'weight']);
    expect(metricsFor('time')).toEqual(['duration']);
    expect(metricsFor('distance_time')).toEqual(['distance', 'duration']);
  });
});

describe('chartPoints', () => {
  it('gives one point per session, oldest first, skipping sessions without a value', () => {
    const sessions = [
      testSession({ id: 'b', startedAt: '2026-12-08T17:00:00+00:00' }),
      testSession({ id: 'c', startedAt: '2026-12-09T17:00:00Z', sets: [testSet({ weightKg: null })] }),
      testSession({ id: 'a', startedAt: '2026-12-01T17:00:00+00:00' }),
    ];
    expect(chartPoints(sessions, 'weight').map((point) => point.id)).toEqual(['a', 'b']);
  });
});

describe('inTimeRange', () => {
  const now = new Date('2026-12-31T12:00:00Z');
  const items = [
    { startedAt: '2026-12-15T12:00:00Z' },
    { startedAt: '2026-11-15T12:00:00Z' },
    { startedAt: '2026-08-15T12:00:00Z' },
    { startedAt: '2026-01-15T12:00:00Z' },
  ];

  it('keeps sessions from the last 1, 3 or 6 months, or all', () => {
    expect(inTimeRange(items, '1m', now)).toHaveLength(1);
    expect(inTimeRange(items, '3m', now)).toHaveLength(2);
    expect(inTimeRange(items, '6m', now)).toHaveLength(3);
    expect(inTimeRange(items, 'all', now)).toHaveLength(4);
  });
});
