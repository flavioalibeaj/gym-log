import { ScrollView } from 'react-native';

import { Chip } from '@/components/ui/chip';
import type { MuscleGroup } from '@/features/exercises/api';

type MuscleGroupFilterProps = {
  muscleGroups: readonly MuscleGroup[];
  selectedId: string | null;
  onChange: (muscleGroupId: string | null) => void;
};

/** One horizontal row: "All" plus one chip per muscle group (a fixed, small set). */
export function MuscleGroupFilter({ muscleGroups, selectedId, onChange }: MuscleGroupFilterProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="gap-2 px-5">
      <Chip
        accessibilityLabel="All muscle groups"
        label="All"
        selected={selectedId === null}
        onPress={() => onChange(null)}
      />
      {muscleGroups.map((group) => (
        <Chip
          key={group.id}
          label={group.name}
          selected={selectedId === group.id}
          // Tapping the selected chip again clears the filter.
          onPress={() => onChange(selectedId === group.id ? null : group.id)}
        />
      ))}
    </ScrollView>
  );
}
