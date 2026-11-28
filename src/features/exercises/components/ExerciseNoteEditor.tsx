import { zodResolver } from '@hookform/resolvers/zod';
import { ActivityIndicator, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { ExercisesServiceError } from '@/features/exercises/api';
import { useExerciseNote, useSaveExerciseNote } from '@/features/exercises/queries';
import { exerciseNoteSchema, type ExerciseNoteValues } from '@/features/exercises/schemas';

type ExerciseNoteEditorProps = { exerciseId: string };

/** The user's long-lived note for an exercise, e.g. "I prefer high bar". */
export function ExerciseNoteEditor({ exerciseId }: ExerciseNoteEditorProps) {
  const note = useExerciseNote(exerciseId);

  if (note.isPending) {
    return (
      <View className="flex-row items-center gap-3 py-2">
        <ActivityIndicator />
        <Text variant="muted">Loading your note…</Text>
      </View>
    );
  }

  if (note.isError) {
    return (
      <View className="gap-3">
        <Text className="text-sm text-destructive">Couldn&apos;t load your note.</Text>
        <Button
          variant="outline"
          className="self-start"
          accessibilityLabel="Try loading the note again"
          onPress={() => void note.refetch()}>
          <Text>Try again</Text>
        </Button>
      </View>
    );
  }

  return <NoteForm exerciseId={exerciseId} initialNote={note.data ?? ''} />;
}

function NoteForm({ exerciseId, initialNote }: { exerciseId: string; initialNote: string }) {
  const save = useSaveExerciseNote(exerciseId);
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ExerciseNoteValues>({
    resolver: zodResolver(exerciseNoteSchema),
    defaultValues: { note: initialNote },
  });

  const onSubmit = handleSubmit(async ({ note }) => {
    try {
      const saved = await save.mutateAsync(note);
      reset({ note: saved ?? '' });
    } catch (error) {
      setError('root.server', {
        message:
          error instanceof ExercisesServiceError
            ? error.message
            : 'Unable to save your note. Try again.',
      });
    }
  });

  const isSaving = isSubmitting || save.isPending;
  const serverError = errors.root?.server?.message;

  return (
    <View className="gap-3">
      <Controller
        control={control}
        name="note"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <Input
            ref={ref}
            accessibilityLabel="Exercise note"
            aria-invalid={Boolean(errors.note)}
            className="h-auto min-h-28 py-2"
            multiline
            onBlur={onBlur}
            onChangeText={onChange}
            placeholder="Your tips for this exercise, e.g. grip, seat height, cues"
            textAlignVertical="top"
            value={value}
          />
        )}
      />
      {errors.note?.message ? (
        <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
          {errors.note.message}
        </Text>
      ) : null}
      {serverError ? (
        <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
          {serverError}
        </Text>
      ) : null}

      <View className="flex-row items-center gap-3">
        <LoadingButton
          accessibilityLabel="Save note"
          className="min-h-11"
          disabled={!isDirty}
          isLoading={isSaving}
          loadingText="Saving…"
          onPress={() => void onSubmit()}>
          <Text>Save note</Text>
        </LoadingButton>
        {!isDirty && save.isSuccess ? (
          <Text variant="muted" accessibilityLiveRegion="polite">
            Saved
          </Text>
        ) : null}
      </View>
    </View>
  );
}
