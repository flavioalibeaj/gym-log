import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack } from 'expo-router';
import { Controller, useFieldArray, useForm, type Control, type FieldPath } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { FormField } from '@/features/auth/components/FormField';
import type { PlanExercise } from '@/features/programs/api';
import { ErrorView, InlineError, LoadingView, NotFoundView } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { usePlan, useUpdatePlanExercise } from '@/features/programs/queries';
import {
  exerciseSlotFormSchema,
  toSlotFormValues,
  toSlotInput,
  type ExerciseSlotFormValues,
  type SlotRef,
} from '@/features/programs/schemas';

/** Loads the slot, then shows the form. */
export function ExerciseSlotEditor({ slotRef }: { slotRef: SlotRef }) {
  const plan = usePlan(slotRef);

  if (plan.isPending) return <LoadingView label="Loading the exercise…" />;
  if (plan.isError) {
    return <ErrorView message="Couldn't load this exercise." onRetry={() => void plan.refetch()} />;
  }

  const slot = plan.data?.days
    .find((day) => day.id === slotRef.dayId)
    ?.exercises.find((item) => item.id === slotRef.slotId);
  if (!slot) return <NotFoundView message="This exercise isn't in the day anymore." />;

  return <ExerciseSlotForm slotRef={slotRef} slot={slot} />;
}

type ExerciseSlotFormProps = { slotRef: SlotRef; slot: PlanExercise };

export function ExerciseSlotForm({ slotRef, slot }: ExerciseSlotFormProps) {
  const update = useUpdatePlanExercise(slotRef);
  const {
    control,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ExerciseSlotFormValues>({
    resolver: zodResolver(exerciseSlotFormSchema),
    defaultValues: toSlotFormValues(slot),
  });
  const progression = useFieldArray({ control, name: 'progression' });

  const submit = handleSubmit(async (values) => {
    try {
      await update.mutateAsync({ slotId: slot.id, slot: toSlotInput(values) });
      router.back();
    } catch (error) {
      setError('root.server', {
        message: errorMessage(error, 'Unable to save the exercise. Try again.'),
      });
    }
  });

  const addStep = () => {
    const steps = getValues('progression');
    const last = steps.at(-1);
    const sets = Number(getValues('sets')) || 3;
    progression.append(
      last
        ? { fromWeek: String(Number(last.fromWeek) + 3), sets: String(Number(last.sets) + 1) }
        : { fromWeek: '4', sets: String(sets + 1) }
    );
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: slot.exerciseName }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="mx-auto w-full max-w-xl gap-6 px-5 pb-12 pt-5">
        <InlineError message={errors.root?.server?.message} />

        <NumberField control={control} name="sets" label="Sets" error={errors.sets?.message} />

        <View className="flex-row gap-3">
          <View className="flex-1">
            <NumberField
              control={control}
              name="repMin"
              label="Min reps"
              error={errors.repMin?.message}
            />
          </View>
          <View className="flex-1">
            <NumberField
              control={control}
              name="repMax"
              label="Max reps"
              error={errors.repMax?.message}
            />
          </View>
        </View>

        <NumberField
          control={control}
          name="restSeconds"
          label="Rest (seconds)"
          error={errors.restSeconds?.message}
        />

        <View className="gap-3">
          <Text variant="small">Set progression (optional)</Text>
          <Text variant="muted">
            Change the number of sets as the weeks go by, e.g. 4 sets from week 4. Before the first
            step, the sets above apply.
          </Text>
          {progression.fields.map((field, index) => (
            <View key={field.id} className="flex-row items-start gap-3">
              <View className="flex-1">
                <NumberField
                  control={control}
                  name={`progression.${index}.fromWeek`}
                  label="From week"
                  accessibilityLabel={`Step ${index + 1} from week`}
                  error={errors.progression?.[index]?.fromWeek?.message}
                />
              </View>
              <View className="flex-1">
                <NumberField
                  control={control}
                  name={`progression.${index}.sets`}
                  label="Sets"
                  accessibilityLabel={`Step ${index + 1} sets`}
                  error={errors.progression?.[index]?.sets?.message}
                />
              </View>
              <Button
                variant="ghost"
                className="mt-7 min-h-11"
                accessibilityLabel={`Remove progression step ${index + 1}`}
                onPress={() => progression.remove(index)}>
                <Text className="text-destructive">Remove</Text>
              </Button>
            </View>
          ))}
          <Button
            variant="outline"
            className="min-h-11 self-start"
            accessibilityLabel="Add progression step"
            onPress={addStep}>
            <Text>Add step</Text>
          </Button>
        </View>

        <LoadingButton
          className="min-h-11"
          accessibilityLabel="Save exercise"
          isLoading={isSubmitting}
          loadingText="Saving…"
          onPress={() => void submit()}>
          <Text>Save</Text>
        </LoadingButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type NumberFieldProps = {
  control: Control<ExerciseSlotFormValues>;
  name: FieldPath<ExerciseSlotFormValues>;
  label: string;
  accessibilityLabel?: string;
  error?: string;
};

function NumberField({ control, name, label, accessibilityLabel, error }: NumberFieldProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onBlur, onChange, ref, value } }) => (
        <FormField label={label} error={error}>
          <Input
            ref={ref}
            accessibilityLabel={accessibilityLabel ?? label}
            aria-invalid={Boolean(error)}
            className="h-11"
            inputMode="numeric"
            keyboardType="number-pad"
            maxLength={4}
            onBlur={onBlur}
            onChangeText={onChange}
            value={typeof value === 'string' ? value : ''}
          />
        </FormField>
      )}
    />
  );
}
