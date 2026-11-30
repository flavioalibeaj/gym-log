import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { Alert, FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { FormField } from '@/features/auth/components/FormField';
import type { PlanDay, PlanExercise } from '@/features/programs/api';
import { EditablePlanExerciseRow } from '@/features/programs/components/PlanExerciseRow';
import { ErrorView, InlineError, LoadingView, NotFoundView } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { WeekdayPicker } from '@/features/programs/components/WeekdayPicker';
import {
  usePlan,
  useRemovePlanExercise,
  useRenameDay,
  useReorderPlanExercises,
  useSetDefaultWeekday,
} from '@/features/programs/queries';
import { dayFormSchema, type DayFormValues, type DayRef } from '@/features/programs/schemas';

/** Customize one day: name, (split) default weekday, and its exercises. */
export function DayEditor({ dayRef }: { dayRef: DayRef }) {
  const plan = usePlan(dayRef);

  if (plan.isPending) return <LoadingView label="Loading the day…" />;
  if (plan.isError) {
    return <ErrorView message="Couldn't load this day." onRetry={() => void plan.refetch()} />;
  }

  const day = plan.data?.days.find((item) => item.id === dayRef.dayId);
  if (!plan.data || !day) return <NotFoundView message="This day doesn't exist anymore." />;

  // Premade splits are read-only (RLS also blocks writes).
  if ('user_id' in plan.data && plan.data.user_id === null) {
    return <NotFoundView message="Premade splits can't be changed. Start one to customize your copy." />;
  }

  return <DayEditorContent dayRef={dayRef} day={day} />;
}

function DayEditorContent({ dayRef, day }: { dayRef: DayRef; day: PlanDay }) {
  const remove = useRemovePlanExercise(dayRef);
  const reorder = useReorderPlanExercises(dayRef, day.id);

  const move = (slot: PlanExercise, direction: -1 | 1) => {
    const ids = day.exercises.map((item) => item.id);
    const from = ids.indexOf(slot.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    reorder.mutate(ids);
  };

  const confirmRemove = (slot: PlanExercise) => {
    Alert.alert('Remove exercise?', `“${slot.exerciseName}” will be removed from ${day.name}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(slot.id) },
    ]);
  };

  const openSlot = (slot: PlanExercise) =>
    router.push({ pathname: '/program/slot', params: { ...dayRef, slotId: slot.id } });

  const swap = (slot: PlanExercise) =>
    router.push({
      pathname: '/program/pick-exercise',
      params: { ...dayRef, mode: 'swap', slotId: slot.id },
    });

  const add = () =>
    router.push({ pathname: '/program/pick-exercise', params: { ...dayRef, mode: 'add' } });

  const mutationError = remove.isError
    ? errorMessage(remove.error, 'Unable to remove the exercise. Try again.')
    : reorder.isError
      ? errorMessage(reorder.error, 'Unable to reorder the exercises. Try again.')
      : null;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: day.name }} />
      <FlatList
        data={day.exercises}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="mx-auto w-full max-w-xl pb-12"
        ListHeaderComponent={
          <View className="gap-5 px-5 pb-4 pt-5">
            <DayNameForm key={day.name} dayRef={dayRef} name={day.name} />
            {dayRef.kind === 'split' ? <DefaultWeekday day={day} /> : null}
            <InlineError message={mutationError} />
            <Text variant="small" className="text-muted-foreground">
              EXERCISES
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Text variant="muted" className="px-5 pb-4">
            No exercises yet. Add the first one.
          </Text>
        }
        renderItem={({ item, index }) => (
          <EditablePlanExerciseRow
            slot={item}
            isFirst={index === 0}
            isLast={index === day.exercises.length - 1}
            disabled={remove.isPending}
            onEdit={openSlot}
            onMove={move}
            onSwap={swap}
            onRemove={confirmRemove}
          />
        )}
        ListFooterComponent={
          <View className="px-5 pt-4">
            <Button className="min-h-11" accessibilityLabel="Add exercise" onPress={add}>
              <Text>Add exercise</Text>
            </Button>
          </View>
        }
      />
    </KeyboardAvoidingView>
  );
}

function DayNameForm({ dayRef, name }: { dayRef: DayRef; name: string }) {
  const rename = useRenameDay(dayRef);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<DayFormValues>({ resolver: zodResolver(dayFormSchema), defaultValues: { name } });

  const submit = handleSubmit(async (values) => {
    try {
      await rename.mutateAsync({ dayId: dayRef.dayId, name: values.name });
    } catch (error) {
      setError('name', { message: errorMessage(error, 'Unable to rename the day. Try again.') });
    }
  });

  return (
    <Controller
      control={control}
      name="name"
      render={({ field: { onBlur, onChange, ref, value } }) => (
        <FormField label="Day name" error={errors.name?.message}>
          <View className="flex-row gap-2">
            <Input
              ref={ref}
              accessibilityLabel="Day name"
              aria-invalid={Boolean(errors.name)}
              className="h-11 flex-1"
              maxLength={50}
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void submit()}
              returnKeyType="done"
              value={value}
            />
            <LoadingButton
              variant="outline"
              className="min-h-11"
              accessibilityLabel="Save day name"
              disabled={!isDirty}
              isLoading={isSubmitting}
              onPress={() => void submit()}>
              <Text>Save</Text>
            </LoadingButton>
          </View>
        </FormField>
      )}
    />
  );
}

function DefaultWeekday({ day }: { day: PlanDay }) {
  const setWeekday = useSetDefaultWeekday();
  return (
    <FormField
      label="Suggested weekday"
      error={
        setWeekday.isError
          ? errorMessage(setWeekday.error, 'Unable to save the weekday. Try again.')
          : undefined
      }>
      <WeekdayPicker
        dayName={day.name}
        value={day.weekday}
        allowNone
        onChange={(weekday) => setWeekday.mutate({ dayId: day.id, weekday })}
      />
      <Text variant="muted">Used as the default when you start this split. Tap again to clear.</Text>
    </FormField>
  );
}
