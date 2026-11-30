import { Children, Fragment, type PropsWithChildren } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { ChoiceChips, type ChoiceOption } from '@/features/exercises/components/ChoiceChips';
import { cn } from '@/lib/utils';

/** A titled group of settings rows, with a divider between rows. */
export function SettingsSection({
  title,
  className,
  children,
}: PropsWithChildren<{ title: string; className?: string }>) {
  const rows = Children.toArray(children);
  return (
    <View className={cn('gap-2', className)}>
      <Text variant="small" accessibilityRole="header" className="px-1 uppercase text-muted-foreground">
        {title}
      </Text>
      <View className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? <View className="h-px bg-border" /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

function RowText({
  label,
  description,
  className = 'flex-1',
}: {
  label: string;
  description?: string;
  className?: string;
}) {
  return (
    <View className={cn('gap-1', className)}>
      <Text className="text-base text-card-foreground">{label}</Text>
      {description ? <Text variant="muted">{description}</Text> : null}
    </View>
  );
}

const ROW = 'min-h-14 px-4 py-3';

type SwitchRowProps = {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
};

export function SwitchRow({ label, description, value, onChange, disabled }: SwitchRowProps) {
  return (
    <View className={cn(ROW, 'flex-row items-center gap-3')}>
      <RowText label={label} description={description} />
      <Switch
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        value={value}
        onValueChange={onChange}
      />
    </View>
  );
}

type ChoiceRowProps<T extends string | number> = {
  label: string;
  description?: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

export function ChoiceRow<T extends string | number>({
  label,
  description,
  options,
  value,
  onChange,
}: ChoiceRowProps<T>) {
  return (
    <View className={cn(ROW, 'gap-3')}>
      <RowText label={label} description={description} className="" />
      <ChoiceChips options={options} value={value} onChange={onChange} />
    </View>
  );
}

type LinkRowProps = {
  label: string;
  description?: string;
  onPress: () => void;
  destructive?: boolean;
};

export function LinkRow({ label, description, onPress, destructive }: LinkRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      className={cn(ROW, 'flex-row items-center gap-3 active:bg-accent')}
      onPress={onPress}>
      <View className="flex-1 gap-1">
        <Text className={cn('text-base', destructive ? 'text-destructive' : 'text-card-foreground')}>
          {label}
        </Text>
        {description ? <Text variant="muted">{description}</Text> : null}
      </View>
      <Text className="text-xl text-muted-foreground" accessibilityElementsHidden importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View className={cn(ROW, 'flex-row items-center gap-3')}>
      <RowText label={label} className="shrink-0" />
      <Text variant="muted" className="flex-1 text-right text-base" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}
