import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { addDays, formatDate, startDateChoices } from '@/features/programs/schedule';

type StartDatePickerProps = {
  value: string;
  onChange: (date: string) => void;
  today: string;
};

/** Quick choices plus a day stepper, so no native date picker is needed. */
export function StartDatePicker({ value, onChange, today }: StartDatePickerProps) {
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-2">
        {startDateChoices(today).map((choice) => (
          <Chip
            key={choice.label}
            label={choice.label}
            selected={choice.value === value}
            onPress={() => onChange(choice.value)}
          />
        ))}
      </View>
      <View className="flex-row items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          className="h-11 w-11"
          accessibilityLabel="One day earlier"
          disabled={value <= today}
          onPress={() => onChange(addDays(value, -1))}>
          <Text>−</Text>
        </Button>
        <Text className="flex-1 text-center font-medium" accessibilityLiveRegion="polite">
          {formatDate(value)}
        </Text>
        <Button
          variant="outline"
          size="icon"
          className="h-11 w-11"
          accessibilityLabel="One day later"
          onPress={() => onChange(addDays(value, 1))}>
          <Text>+</Text>
        </Button>
      </View>
    </View>
  );
}
