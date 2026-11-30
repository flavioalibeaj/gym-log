import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { FormField } from '@/features/auth/components/FormField';
import { ExercisesServiceError } from '@/features/exercises/api';
import { ChoiceChips, type ChoiceOption } from '@/features/exercises/components/ChoiceChips';
import { EQUIPMENT_LABELS, TRACKING_TYPE_LABELS } from '@/features/exercises/labels';
import { useMuscleGroups } from '@/features/exercises/queries';
import {
  EQUIPMENT,
  exerciseFormSchema,
  TRACKING_TYPES,
  type Equipment,
  type ExerciseFormValues,
  type TrackingType,
} from '@/features/exercises/schemas';

const EQUIPMENT_OPTIONS: ChoiceOption<Equipment | null>[] = [
  { value: null, label: 'None' },
  ...EQUIPMENT.map((value) => ({ value, label: EQUIPMENT_LABELS[value] })),
];

const TRACKING_OPTIONS: ChoiceOption<TrackingType>[] = TRACKING_TYPES.map((value) => ({
  value,
  label: TRACKING_TYPE_LABELS[value],
}));

export const EMPTY_EXERCISE_FORM: ExerciseFormValues = {
  name: '',
  muscleGroupId: '',
  equipment: null,
  trackingType: 'weight_reps',
};

type ExerciseFormProps = {
  defaultValues: ExerciseFormValues;
  submitLabel: string;
  submittingLabel: string;
  fallbackError: string;
  onSubmit: (values: ExerciseFormValues) => Promise<unknown>;
};

/** Create / edit form for a custom exercise. Server errors map back to fields. */
export function ExerciseForm({
  defaultValues,
  submitLabel,
  submittingLabel,
  fallbackError,
  onSubmit,
}: ExerciseFormProps) {
  const muscleGroups = useMuscleGroups();
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ExerciseFormValues>({
    resolver: zodResolver(exerciseFormSchema),
    defaultValues,
  });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof ExercisesServiceError && error.code === 'duplicate_name') {
        setError('name', { message: error.message }, { shouldFocus: true });
        return;
      }
      if (error instanceof ExercisesServiceError && error.code === 'tracking_type_locked') {
        setError('trackingType', { message: error.message });
        return;
      }
      setError('root.server', {
        message: error instanceof ExercisesServiceError ? error.message : fallbackError,
      });
    }
  });

  const serverError = errors.root?.server?.message;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="mx-auto w-full max-w-xl gap-6 px-5 pb-12 pt-5">
        {serverError ? (
          <View className="rounded-md border border-destructive/40 bg-destructive/10 p-3">
            <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
              {serverError}
            </Text>
          </View>
        ) : null}

        <Controller
          control={control}
          name="name"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <FormField label="Name" error={errors.name?.message}>
              <Input
                ref={ref}
                accessibilityLabel="Name"
                aria-invalid={Boolean(errors.name)}
                autoCapitalize="words"
                className="h-11"
                maxLength={100}
                onBlur={onBlur}
                onChangeText={onChange}
                placeholder="e.g. Machine Chest Press"
                returnKeyType="done"
                value={value}
              />
            </FormField>
          )}
        />

        <Controller
          control={control}
          name="muscleGroupId"
          render={({ field: { onChange, value } }) => (
            <FormField label="Muscle group" error={errors.muscleGroupId?.message}>
              {muscleGroups.isPending ? (
                <ActivityIndicator
                  className="self-start"
                  accessibilityLabel="Loading muscle groups"
                />
              ) : muscleGroups.isError ? (
                <View className="gap-2">
                  <Text className="text-sm text-destructive">
                    Couldn&apos;t load the muscle groups.
                  </Text>
                  <Button
                    variant="outline"
                    className="self-start"
                    accessibilityLabel="Try loading the muscle groups again"
                    onPress={() => void muscleGroups.refetch()}>
                    <Text>Try again</Text>
                  </Button>
                </View>
              ) : (
                <ChoiceChips
                  options={muscleGroups.data.map((group) => ({
                    value: group.id,
                    label: group.name,
                  }))}
                  value={value}
                  onChange={onChange}
                />
              )}
            </FormField>
          )}
        />

        <Controller
          control={control}
          name="equipment"
          render={({ field: { onChange, value } }) => (
            <FormField label="Equipment" error={errors.equipment?.message}>
              <ChoiceChips options={EQUIPMENT_OPTIONS} value={value} onChange={onChange} />
            </FormField>
          )}
        />

        <Controller
          control={control}
          name="trackingType"
          render={({ field: { onChange, value } }) => (
            <FormField label="What you track" error={errors.trackingType?.message}>
              <ChoiceChips options={TRACKING_OPTIONS} value={value} onChange={onChange} />
            </FormField>
          )}
        />

        <LoadingButton
          accessibilityLabel={submitLabel}
          className="min-h-11"
          isLoading={isSubmitting}
          loadingText={submittingLabel}
          onPress={() => void submit()}>
          <Text>{submitLabel}</Text>
        </LoadingButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
