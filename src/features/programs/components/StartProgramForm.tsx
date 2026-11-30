import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { FormField } from '@/features/auth/components/FormField';
import { ChoiceChips } from '@/features/exercises/components/ChoiceChips';
import type { Split } from '@/features/programs/api';
import { StartDatePicker } from '@/features/programs/components/StartDatePicker';
import { InlineError } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { WeekdayPicker } from '@/features/programs/components/WeekdayPicker';
import { useFindActiveProgram, useStartProgram } from '@/features/programs/queries';
import {
  SCHEDULE_MODE_HINTS,
  SCHEDULE_MODE_LABELS,
  toIsoDate,
  WEEK_CHOICES,
} from '@/features/programs/schedule';
import {
  SCHEDULE_MODES,
  startProgramFormSchema,
  type StartProgramFormValues,
} from '@/features/programs/schemas';

const MODE_OPTIONS = SCHEDULE_MODES.map((value) => ({ value, label: SCHEDULE_MODE_LABELS[value] }));

type StartProgramFormProps = {
  split: Split;
  /** Injectable for tests. */
  today?: string;
};

/** Choose schedule mode, weeks and start date, then copy the split into a program. */
export function StartProgramForm({ split, today = toIsoDate(new Date()) }: StartProgramFormProps) {
  const findActiveProgram = useFindActiveProgram();
  const start = useStartProgram();

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StartProgramFormValues>({
    resolver: zodResolver(startProgramFormSchema),
    defaultValues: {
      name: split.name,
      scheduleMode: 'fixed_weekdays',
      totalWeeks: String(split.default_weeks),
      startDate: today,
      weekdays: split.days.map((day) => day.weekday),
    },
  });

  const scheduleMode = useWatch({ control, name: 'scheduleMode' });
  const weekdays = useWatch({ control, name: 'weekdays' });

  const run = async (values: StartProgramFormValues) => {
    try {
      await start.mutateAsync({
        templateId: split.id,
        name: values.name,
        scheduleMode: values.scheduleMode,
        totalWeeks: Number(values.totalWeeks),
        startDate: values.startDate,
        // Validated: every day has a weekday in fixed mode.
        weekdays:
          values.scheduleMode === 'fixed_weekdays'
            ? values.weekdays.map((weekday) => weekday ?? 0)
            : null,
      });
      router.dismissTo('/program');
    } catch (error) {
      setError('root.server', {
        message: errorMessage(error, 'Unable to start the program. Try again.'),
      });
    }
  };

  const submit = handleSubmit(async (values) => {
    let current;
    try {
      current = await findActiveProgram();
    } catch (error) {
      setError('root.server', {
        message: errorMessage(error, 'Unable to start the program. Try again.'),
      });
      return;
    }
    if (!current) return run(values);
    Alert.alert(
      'End your current program?',
      `“${current.name}” will be marked completed. Its workouts stay in your history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Start new program', onPress: () => void run(values) },
      ]
    );
  });

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="mx-auto w-full max-w-xl gap-6 px-5 pb-12 pt-5">
        <InlineError message={errors.root?.server?.message} />

        <Controller
          control={control}
          name="name"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <FormField label="Program name" error={errors.name?.message}>
              <Input
                ref={ref}
                accessibilityLabel="Program name"
                className="h-11"
                maxLength={100}
                onBlur={onBlur}
                onChangeText={onChange}
                placeholder={split.name}
                value={value}
              />
            </FormField>
          )}
        />

        <Controller
          control={control}
          name="scheduleMode"
          render={({ field: { onChange, value } }) => (
            <FormField label="Schedule">
              <ChoiceChips options={MODE_OPTIONS} value={value} onChange={onChange} />
              <Text variant="muted">{SCHEDULE_MODE_HINTS[value]}</Text>
            </FormField>
          )}
        />

        {scheduleMode === 'fixed_weekdays' ? (
          <View className="gap-4">
            {split.days.map((day, index) => (
              <Controller
                key={day.id}
                control={control}
                name={`weekdays.${index}`}
                render={({ field: { onChange, value } }) => (
                  <FormField label={day.name} error={errors.weekdays?.[index]?.message}>
                    <WeekdayPicker
                      dayName={day.name}
                      value={value}
                      onChange={onChange}
                      taken={weekdays.filter(
                        (weekday, i): weekday is number => i !== index && weekday !== null
                      )}
                    />
                  </FormField>
                )}
              />
            ))}
          </View>
        ) : null}

        <Controller
          control={control}
          name="totalWeeks"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <FormField label="Weeks" error={errors.totalWeeks?.message}>
              <View className="flex-row flex-wrap gap-2">
                {WEEK_CHOICES.map((weeks) => (
                  <Chip
                    key={weeks}
                    label={String(weeks)}
                    accessibilityLabel={`${weeks} weeks`}
                    selected={value === String(weeks)}
                    onPress={() => onChange(String(weeks))}
                  />
                ))}
              </View>
              <Input
                ref={ref}
                accessibilityLabel="Number of weeks"
                aria-invalid={Boolean(errors.totalWeeks)}
                className="h-11"
                inputMode="numeric"
                keyboardType="number-pad"
                maxLength={3}
                onBlur={onBlur}
                onChangeText={onChange}
                placeholder="Custom"
                value={value}
              />
            </FormField>
          )}
        />

        <Controller
          control={control}
          name="startDate"
          render={({ field: { onChange, value } }) => (
            <FormField label="Start date" error={errors.startDate?.message}>
              <StartDatePicker value={value} onChange={onChange} today={today} />
            </FormField>
          )}
        />

        <LoadingButton
          className="min-h-11"
          accessibilityLabel="Start program"
          isLoading={start.isPending}
          loadingText="Starting…"
          onPress={() => void submit()}>
          <Text>Start program</Text>
        </LoadingButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
