import type { TrackingType } from '@/features/exercises/schemas';
import type { ExerciseSession, HistorySet } from '@/features/history/api';
import { completedReps } from '@/features/workout/format';

/**
 * Exercise history chart (SPEC 3.9). One point per session. Failed sets
 * ("10f") count as reps − 1 everywhere; unsure sets ("8?") are included but
 * make their point hollow.
 */

export type ChartMetric = 'e1rm' | 'weight' | 'volume' | 'reps' | 'duration' | 'distance';

export const METRIC_LABELS: Record<ChartMetric, string> = {
  e1rm: 'Est. 1RM',
  weight: 'Heaviest',
  volume: 'Volume',
  reps: 'Total reps',
  duration: 'Longest',
  distance: 'Distance',
};

/** The metrics that make sense for a tracking type. The first is the default. */
export function metricsFor(trackingType: TrackingType): ChartMetric[] {
  switch (trackingType) {
    case 'weight_reps':
      return ['e1rm', 'weight', 'volume', 'reps'];
    case 'bodyweight_reps':
    case 'assisted_reps':
      return ['reps', 'weight'];
    case 'time':
      return ['duration'];
    case 'distance_time':
      return ['distance', 'duration'];
  }
}

/** Weight-based values are in kg and get converted for display. */
export function isWeightMetric(metric: ChartMetric) {
  return metric === 'e1rm' || metric === 'weight' || metric === 'volume';
}

/** Epley: weight × (1 + reps / 30). A single rep is the weight itself. */
export function estimatedOneRepMax(weightKg: number, reps: number) {
  if (reps <= 0) return null;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

type Value = { value: number; hollow: boolean };

/** The set with the highest value. On a tie a sure set wins, so the point is only hollow if it has to be. */
function best(sets: readonly HistorySet[], valueOf: (set: HistorySet) => number | null): Value | null {
  let result: Value | null = null;
  for (const set of sets) {
    const value = valueOf(set);
    if (value === null) continue;
    if (
      !result ||
      value > result.value ||
      (value === result.value && result.hollow && !set.repsUncertain)
    ) {
      result = { value, hollow: set.repsUncertain };
    }
  }
  return result;
}

function total(sets: readonly HistorySet[], valueOf: (set: HistorySet) => number | null): Value | null {
  let sum = 0;
  let counted = 0;
  let hollow = false;
  for (const set of sets) {
    const value = valueOf(set);
    if (value === null) continue;
    sum += value;
    counted += 1;
    hollow ||= set.repsUncertain;
  }
  return counted > 0 ? { value: sum, hollow } : null;
}

const reps = (set: HistorySet) => completedReps(set.reps, set.failedLastRep);

/** A session's value for a metric, or null when it has no usable set. */
export function sessionValue(sets: readonly HistorySet[], metric: ChartMetric): Value | null {
  switch (metric) {
    case 'e1rm':
      return best(sets, (set) => {
        const done = reps(set);
        return set.weightKg === null || done === null ? null : estimatedOneRepMax(set.weightKg, done);
      });
    case 'weight':
      return best(sets, (set) => set.weightKg);
    case 'volume':
      return total(sets, (set) => {
        const done = reps(set);
        return set.weightKg === null || done === null ? null : set.weightKg * done;
      });
    case 'reps':
      return total(sets, reps);
    case 'duration':
      // No reps, so nothing can be unsure.
      return withoutMarkers(best(sets, (set) => set.durationSeconds));
    case 'distance':
      return withoutMarkers(total(sets, (set) => set.distanceM));
  }
}

function withoutMarkers(value: Value | null): Value | null {
  return value ? { ...value, hollow: false } : null;
}

export type ChartPoint = { id: string; startedAt: string; value: number; hollow: boolean };

/** Points for the chart, oldest first. */
export function chartPoints(sessions: readonly ExerciseSession[], metric: ChartMetric): ChartPoint[] {
  const points: ChartPoint[] = [];
  for (const session of sessions) {
    const value = sessionValue(session.sets, metric);
    if (value) points.push({ id: session.id, startedAt: session.startedAt, ...value });
  }
  return points.sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
}

export type TimeRange = '1m' | '3m' | '6m' | 'all';

export const TIME_RANGES: { value: TimeRange; label: string }[] = [
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: 'all', label: 'All' },
];

const RANGE_MONTHS: Record<Exclude<TimeRange, 'all'>, number> = { '1m': 1, '3m': 3, '6m': 6 };

/** Sessions on or after the start of the range, counted back from `now`. */
export function inTimeRange<T extends { startedAt: string }>(
  items: readonly T[],
  range: TimeRange,
  now: Date
): T[] {
  if (range === 'all') return [...items];
  const start = new Date(now);
  start.setMonth(start.getMonth() - RANGE_MONTHS[range]);
  return items.filter((item) => Date.parse(item.startedAt) >= start.getTime());
}
