import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { ScrollView, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { FormField } from '@/features/auth/components/FormField';
import { ChoiceChips } from '@/features/exercises/components/ChoiceChips';
import type { Program } from '@/features/programs/api';
import { InlineError } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { WeekdayPicker } from '@/features/programs/components/WeekdayPicker';
import { useSetProgramSchedule } from '@/features/programs/queries';
import { SCHEDULE_MODE_HINTS, SCHEDULE_MODE_LABELS } from '@/features/programs/schedule';
import {
  SCHEDULE_MODES,
  scheduleFormSchema,
  type ScheduleFormValues,
} from '@/features/programs/schemas';

const MODE_OPTIONS = SCHEDULE_MODES.map((value) => ({ value, label: SCHEDULE_MODE_LABELS[value] }));

/** Schedule mode, day order and weekdays of a program. */
export function ScheduleForm({ program }: { program: Program }) {
  const save = useSetProgramSchedule(program);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      scheduleMode: program.schedule_mode,
      days: program.days.map((day) => ({ id: day.id, name: day.name, weekday: day.weekday })),
    },
  });
  const days = useFieldArray({ control, name: 'days', keyName: 'key' });
  const scheduleMode = useWatch({ control, name: 'scheduleMode' });
  const values = useWatch({ control, name: 'days' });

  const submit = handleSubmit(async (form) => {
    try {
      await save.mutateAsync({ scheduleMode: form.scheduleMode, days: form.days });
      router.back();
    } catch (error) {
      setError('root.server', {
        message: errorMessage(error, 'Unable to save the schedule. Try again.'),
      });
    }
  });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="mx-auto w-full max-w-xl gap-6 px-5 pb-12 pt-5">
      <InlineError message={errors.root?.server?.message} />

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

      <View className="gap-4">
        <Text variant="small">Days</Text>
        {days.fields.map((field, index) => (
          <View key={field.key} className="gap-2 rounded-xl border border-border p-3">
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 font-medium">{field.name}</Text>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 min-w-11"
                accessibilityLabel={`Move ${field.name} up`}
                disabled={index === 0}
                onPress={() => days.swap(index, index - 1)}>
                <Text>↑</Text>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 min-w-11"
                accessibilityLabel={`Move ${field.name} down`}
                disabled={index === days.fields.length - 1}
                onPress={() => days.swap(index, index + 1)}>
                <Text>↓</Text>
              </Button>
            </View>
            {scheduleMode === 'fixed_weekdays' ? (
              <Controller
                control={control}
                name={`days.${index}.weekday`}
                render={({ field: { onChange, value } }) => (
                  <FormField label="Weekday" error={errors.days?.[index]?.message}>
                    <WeekdayPicker
                      dayName={field.name}
                      value={value}
                      onChange={onChange}
                      taken={values.flatMap((day, i) =>
                        i !== index && day.weekday !== null ? [day.weekday] : []
                      )}
                    />
                  </FormField>
                )}
              />
            ) : null}
          </View>
        ))}
        {scheduleMode === 'sequence' ? (
          <Text variant="muted">Days are done in this order, then it starts over.</Text>
        ) : null}
      </View>

      <LoadingButton
        className="min-h-11"
        accessibilityLabel="Save schedule"
        isLoading={isSubmitting}
        loadingText="Saving…"
        onPress={() => void submit()}>
        <Text>Save schedule</Text>
      </LoadingButton>
    </ScrollView>
  );
}
