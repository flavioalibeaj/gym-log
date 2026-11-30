import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import type { TrackingType } from '@/features/exercises/schemas';
import type { HistorySet } from '@/features/history/api';
import { formatSet, SET_TYPE_LABELS } from '@/features/workout/format';
import type { WeightUnit } from '@/features/workout/units';

function setExtras(set: HistorySet) {
  return [
    set.repsUncertain ? 'unsure' : null,
    set.rir === null ? null : `RIR ${set.rir}`,
    set.setType ? SET_TYPE_LABELS[set.setType] : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Logged sets with their markers ("10f", "8?"), "unsure" label, RIR, set type and note. */
export function SetLines({
  sets,
  trackingType,
  unit,
}: {
  sets: readonly HistorySet[];
  trackingType: TrackingType;
  unit: WeightUnit;
}) {
  return (
    <View className="gap-1.5">
      {sets.map((set) => {
        const extras = setExtras(set);
        return (
          <View key={set.id} className="flex-row gap-3">
            <Text className="w-12 text-sm text-muted-foreground">Set {set.setNumber}</Text>
            <View className="flex-1 gap-0.5">
              <View className="flex-row flex-wrap items-baseline gap-x-3">
                <Text className="text-sm font-medium">{formatSet(set, trackingType, unit)}</Text>
                {extras ? <Text className="text-xs text-muted-foreground">{extras}</Text> : null}
              </View>
              {set.note ? (
                <Text className="text-sm italic text-muted-foreground">{set.note}</Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
