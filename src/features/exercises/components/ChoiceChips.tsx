import { View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { cn } from '@/lib/utils';

export type ChoiceOption<T> = { value: T; label: string };

type ChoiceChipsProps<T> = {
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

/** Single-select chips that wrap onto several lines. */
export function ChoiceChips<T extends string | number | null>({
  options,
  value,
  onChange,
  className,
}: ChoiceChipsProps<T>) {
  return (
    <View accessibilityRole="radiogroup" className={cn('flex-row flex-wrap gap-2', className)}>
      {options.map((option) => (
        <Chip
          key={option.value ?? '__none__'}
          accessibilityRole="radio"
          accessibilityState={{ checked: option.value === value }}
          label={option.label}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}
