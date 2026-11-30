import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { sessionDateLabel } from '@/features/dashboard/format';
import type { TrackingType } from '@/features/exercises/schemas';
import type { ExerciseSession } from '@/features/history/api';
import { ProgressChart } from '@/features/history/components/ProgressChart';
import { SetLines } from '@/features/history/components/SetLines';
import {
  chartPoints,
  inTimeRange,
  isWeightMetric,
  METRIC_LABELS,
  metricsFor,
  TIME_RANGES,
  type ChartMetric,
  type TimeRange,
} from '@/features/history/metrics';
import { useExerciseHistory } from '@/features/history/queries';
import { useProfile } from '@/features/profile/queries';
import { toIsoDate } from '@/features/programs/schedule';
import { formatDuration } from '@/features/workout/format';
import { toDisplayWeight, type WeightUnit } from '@/features/workout/units';

const PAGE = 10;

/** Chart values in the user's units, and how to label them. */
function displayValue(metric: ChartMetric, value: number, unit: WeightUnit) {
  return isWeightMetric(metric) ? toDisplayWeight(value, unit) : value;
}

function valueFormatter(metric: ChartMetric, unit: WeightUnit) {
  return (value: number) => {
    switch (metric) {
      case 'e1rm':
      case 'weight':
        return `${Math.round(value * 10) / 10} ${unit}`;
      case 'volume':
        return `${Math.round(value)} ${unit}`;
      case 'reps':
        return `${Math.round(value)} reps`;
      case 'duration':
        return formatDuration(Math.round(value));
      case 'distance':
        return `${Math.round(value) / 1000} km`;
    }
  };
}

function metricLabel(metric: ChartMetric, trackingType: TrackingType) {
  if (metric !== 'weight') return METRIC_LABELS[metric];
  if (trackingType === 'bodyweight_reps') return 'Added weight';
  if (trackingType === 'assisted_reps') return 'Assistance';
  return METRIC_LABELS.weight;
}

/** Chart + every session of one exercise, on its detail screen (SPEC 3.9). */
export function ExerciseHistory({
  exerciseId,
  trackingType,
}: {
  exerciseId: string;
  trackingType: TrackingType;
}) {
  const history = useExerciseHistory(exerciseId);
  const { unit } = useProfile();
  const metrics = metricsFor(trackingType);
  const [chosenMetric, setMetric] = useState<ChartMetric>(metrics[0]);
  const metric = metrics.includes(chosenMetric) ? chosenMetric : metrics[0];
  const [range, setRange] = useState<TimeRange>('all');
  const [visible, setVisible] = useState(PAGE);

  const { sessions } = history;
  if (sessions.length === 0) {
    if (history.isPending && history.fetchStatus === 'paused') {
      return <Text variant="muted">You&apos;re offline. Your history shows here once you&apos;re back online.</Text>;
    }
    if (history.isPending) return <ActivityIndicator accessibilityLabel="Loading history" />;
    if (history.isError) {
      return (
        <View className="gap-2">
          <Text variant="muted">Couldn&apos;t load the history of this exercise.</Text>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 self-start"
            accessibilityLabel="Retry loading history"
            onPress={() => void history.refetch()}>
            <Text>Try again</Text>
          </Button>
        </View>
      );
    }
    return (
      <Text variant="muted">
        No sessions yet. Log this exercise in a workout to see your progress here.
      </Text>
    );
  }

  const inRange = inTimeRange(sessions, range, new Date());
  const label = metricLabel(metric, trackingType);
  const points = chartPoints(inRange, metric).map((point) => ({
    ...point,
    value: displayValue(metric, point.value, unit),
  }));
  const today = toIsoDate(new Date());

  return (
    <View className="gap-4">
      {metrics.length > 1 ? (
        <View className="flex-row flex-wrap gap-2">
          {metrics.map((choice) => (
            <Chip
              key={choice}
              label={metricLabel(choice, trackingType)}
              selected={choice === metric}
              accessibilityLabel={`Chart ${metricLabel(choice, trackingType)}`}
              onPress={() => setMetric(choice)}
            />
          ))}
        </View>
      ) : null}

      <View className="flex-row gap-2">
        {TIME_RANGES.map((choice) => (
          <Chip
            key={choice.value}
            label={choice.label}
            selected={choice.value === range}
            className="flex-1 px-2"
            accessibilityLabel={`Time range ${choice.label}`}
            onPress={() => {
              setRange(choice.value);
              setVisible(PAGE);
            }}
          />
        ))}
      </View>

      {points.length > 0 ? (
        <ProgressChart points={points} formatValue={valueFormatter(metric, unit)} label={label} />
      ) : (
        <Text variant="muted">No sessions with {label.toLowerCase()} in this time range.</Text>
      )}

      {inRange.length > 0 ? (
        <View className="gap-3">
          {inRange.slice(0, visible).map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              trackingType={trackingType}
              unit={unit}
              today={today}
            />
          ))}
          {inRange.length > visible ? (
            <Button
              variant="outline"
              className="min-h-11"
              accessibilityLabel="Show more sessions"
              onPress={() => setVisible((count) => count + PAGE)}>
              <Text>Show more</Text>
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function SessionRow({
  session,
  trackingType,
  unit,
  today,
}: {
  session: ExerciseSession;
  trackingType: TrackingType;
  unit: WeightUnit;
  today: string;
}) {
  const date = sessionDateLabel(session.startedAt, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${session.dayName}, ${date}`}
      accessibilityHint="Opens the workout"
      onPress={() =>
        router.push({ pathname: '/history/[workoutId]', params: { workoutId: session.workoutId } })
      }
      className="min-h-11 gap-2 rounded-lg border border-border p-3 active:bg-accent">
      <View className="flex-row justify-between gap-3">
        <Text className="flex-1 text-sm font-semibold">{session.dayName}</Text>
        <Text variant="muted">{date}</Text>
      </View>
      <SetLines sets={session.sets} trackingType={trackingType} unit={unit} />
    </Pressable>
  );
}
