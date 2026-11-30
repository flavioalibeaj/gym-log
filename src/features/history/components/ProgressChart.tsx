import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { Text } from '@/components/ui/text';
import { formatDate, toIsoDate } from '@/features/programs/schedule';
import type { ChartPoint } from '@/features/history/metrics';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { THEME } from '@/lib/colors';

const HEIGHT = 160;
const RADIUS = 4;
const PAD = RADIUS + 2;

function dateLabel(iso: string) {
  return formatDate(toIsoDate(new Date(iso)));
}

/** Where each point goes: x by date, y by value. A single point (or a flat line) sits in the middle. */
export function layoutPoints(points: readonly ChartPoint[], width: number, height: number) {
  const times = points.map((point) => Date.parse(point.startedAt));
  const values = points.map((point) => point.value);
  const [minT, maxT] = [Math.min(...times), Math.max(...times)];
  const [minV, maxV] = [Math.min(...values), Math.max(...values)];
  const innerW = Math.max(0, width - 2 * PAD);
  const innerH = Math.max(0, height - 2 * PAD);

  return points.map((point, i) => ({
    ...point,
    x: PAD + (maxT === minT ? innerW / 2 : ((times[i] - minT) / (maxT - minT)) * innerW),
    y: PAD + (maxV === minV ? innerH / 2 : (1 - (values[i] - minV) / (maxV - minV)) * innerH),
  }));
}

/**
 * A small line chart of one value per session (SPEC 3.9). Unsure sessions
 * are drawn as hollow points.
 */
export function ProgressChart({
  points,
  formatValue,
  label,
}: {
  /** Oldest first, values already in display units. */
  points: readonly ChartPoint[];
  formatValue: (value: number) => string;
  /** What the chart shows, e.g. "Est. 1RM", for screen readers. */
  label: string;
}) {
  const scheme = useColorScheme();
  const colors = THEME[scheme === 'dark' ? 'dark' : 'light'];
  const [width, setWidth] = useState(0);

  if (points.length === 0) return null;

  const values = points.map((point) => point.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const first = points[0];
  const last = points[points.length - 1];
  const laidOut = width > 0 ? layoutPoints(points, width, HEIGHT) : [];
  const hasHollow = points.some((point) => point.hollow);

  const summary = `${label} chart, ${points.length} ${points.length === 1 ? 'session' : 'sessions'} from ${dateLabel(first.startedAt)} to ${dateLabel(last.startedAt)}. Latest ${formatValue(last.value)}, best ${formatValue(max)}.`;

  return (
    <View className="gap-2" accessible accessibilityRole="image" accessibilityLabel={summary}>
      <View className="flex-row gap-2">
        <View className="w-16 justify-between py-0.5">
          <Text className="text-xs text-muted-foreground">{formatValue(max)}</Text>
          {max !== min ? (
            <Text className="text-xs text-muted-foreground">{formatValue(min)}</Text>
          ) : null}
        </View>
        <View
          testID="progress-chart-plot"
          className="h-40 flex-1"
          onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}>
          {width > 0 ? (
            <Svg width={width} height={HEIGHT}>
              <Line x1={0} x2={width} y1={PAD} y2={PAD} stroke={colors.border} strokeWidth={1} />
              <Line
                x1={0}
                x2={width}
                y1={HEIGHT - PAD}
                y2={HEIGHT - PAD}
                stroke={colors.border}
                strokeWidth={1}
              />
              {laidOut.length > 1 ? (
                <Polyline
                  points={laidOut.map((point) => `${point.x},${point.y}`).join(' ')}
                  fill="none"
                  stroke={colors.foreground}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              ) : null}
              {laidOut.map((point) => (
                <Circle
                  key={point.id}
                  cx={point.x}
                  cy={point.y}
                  r={RADIUS}
                  fill={point.hollow ? colors.background : colors.foreground}
                  stroke={colors.foreground}
                  strokeWidth={2}
                />
              ))}
            </Svg>
          ) : null}
        </View>
      </View>
      <View className="flex-row gap-2">
        <View className="w-16" />
        <View className="flex-1 flex-row justify-between">
          <Text className="text-xs text-muted-foreground">{dateLabel(first.startedAt)}</Text>
          {points.length > 1 ? (
            <Text className="text-xs text-muted-foreground">{dateLabel(last.startedAt)}</Text>
          ) : null}
        </View>
      </View>
      {hasHollow ? (
        <Text className="text-xs text-muted-foreground">○ Hollow points include unsure reps (?).</Text>
      ) : null}
    </View>
  );
}
