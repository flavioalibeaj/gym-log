import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { FormField } from '@/features/auth/components/FormField';
import { InlineError } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { WEEK_CHOICES } from '@/features/programs/schedule';
import {
  duplicateFormSchema,
  programDetailsFormSchema,
  splitFormSchema,
  type DuplicateFormValues,
  type ProgramDetailsFormValues,
  type SplitFormValues,
} from '@/features/programs/schemas';

function FormScreen({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="mx-auto w-full max-w-xl gap-6 px-5 pb-12 pt-5">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type FormProps<T> = {
  defaultValues: T;
  onSubmit: (values: T) => Promise<unknown>;
  fallbackError: string;
};

// ---------------------------------------------------------------------------
// Program name + notes
// ---------------------------------------------------------------------------

export function ProgramDetailsForm({
  defaultValues,
  onSubmit,
  fallbackError,
}: FormProps<ProgramDetailsFormValues>) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProgramDetailsFormValues>({
    resolver: zodResolver(programDetailsFormSchema),
    defaultValues,
  });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      setError('root.server', { message: errorMessage(error, fallbackError) });
    }
  });

  return (
    <FormScreen>
      <InlineError message={errors.root?.server?.message} />
      <Controller
        control={control}
        name="name"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Name" error={errors.name?.message}>
            <Input
              ref={ref}
              accessibilityLabel="Name"
              aria-invalid={Boolean(errors.name)}
              className="h-11"
              maxLength={100}
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
            />
          </FormField>
        )}
      />
      <Controller
        control={control}
        name="notes"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Notes" error={errors.notes?.message}>
            <Input
              ref={ref}
              accessibilityLabel="Notes"
              className="min-h-32 py-2"
              maxLength={5000}
              multiline
              onBlur={onBlur}
              onChangeText={onChange}
              placeholder="e.g. Deload in week 5. Swapped deadlifts for SLDL."
              textAlignVertical="top"
              value={value}
            />
          </FormField>
        )}
      />
      <LoadingButton
        className="min-h-11"
        accessibilityLabel="Save"
        isLoading={isSubmitting}
        loadingText="Saving…"
        onPress={() => void submit()}>
        <Text>Save</Text>
      </LoadingButton>
    </FormScreen>
  );
}

// ---------------------------------------------------------------------------
// Duplicate (save a copy)
// ---------------------------------------------------------------------------

export function DuplicateForm({ defaultValues, onSubmit, fallbackError }: FormProps<DuplicateFormValues>) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DuplicateFormValues>({ resolver: zodResolver(duplicateFormSchema), defaultValues });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      setError('root.server', { message: errorMessage(error, fallbackError) });
    }
  });

  return (
    <FormScreen>
      <Text variant="muted">
        The copy is saved with all your changes. You can activate it later from Saved copies.
      </Text>
      <InlineError message={errors.root?.server?.message} />
      <Controller
        control={control}
        name="name"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Name of the copy" error={errors.name?.message}>
            <Input
              ref={ref}
              accessibilityLabel="Name of the copy"
              aria-invalid={Boolean(errors.name)}
              className="h-11"
              maxLength={100}
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void submit()}
              returnKeyType="done"
              value={value}
            />
          </FormField>
        )}
      />
      <LoadingButton
        className="min-h-11"
        accessibilityLabel="Save copy"
        isLoading={isSubmitting}
        loadingText="Saving…"
        onPress={() => void submit()}>
        <Text>Save copy</Text>
      </LoadingButton>
    </FormScreen>
  );
}

// ---------------------------------------------------------------------------
// Custom split: name, description, default weeks
// ---------------------------------------------------------------------------

export const EMPTY_SPLIT_FORM: SplitFormValues = { name: '', description: '', defaultWeeks: '8' };

export function SplitForm({
  defaultValues,
  onSubmit,
  fallbackError,
  submitLabel,
}: FormProps<SplitFormValues> & { submitLabel: string }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SplitFormValues>({ resolver: zodResolver(splitFormSchema), defaultValues });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      setError('root.server', { message: errorMessage(error, fallbackError) });
    }
  });

  return (
    <FormScreen>
      <InlineError message={errors.root?.server?.message} />
      <Controller
        control={control}
        name="name"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Name" error={errors.name?.message}>
            <Input
              ref={ref}
              accessibilityLabel="Split name"
              aria-invalid={Boolean(errors.name)}
              className="h-11"
              maxLength={100}
              onBlur={onBlur}
              onChangeText={onChange}
              placeholder="e.g. My Push/Pull"
              value={value}
            />
          </FormField>
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Description (optional)" error={errors.description?.message}>
            <Input
              ref={ref}
              accessibilityLabel="Description"
              className="min-h-24 py-2"
              maxLength={2000}
              multiline
              onBlur={onBlur}
              onChangeText={onChange}
              textAlignVertical="top"
              value={value}
            />
          </FormField>
        )}
      />
      <Controller
        control={control}
        name="defaultWeeks"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Suggested weeks" error={errors.defaultWeeks?.message}>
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
              accessibilityLabel="Suggested number of weeks"
              aria-invalid={Boolean(errors.defaultWeeks)}
              className="h-11"
              inputMode="numeric"
              keyboardType="number-pad"
              maxLength={3}
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
            />
          </FormField>
        )}
      />
      <LoadingButton
        className="min-h-11"
        accessibilityLabel={submitLabel}
        isLoading={isSubmitting}
        loadingText="Saving…"
        onPress={() => void submit()}>
        <Text>{submitLabel}</Text>
      </LoadingButton>
    </FormScreen>
  );
}
