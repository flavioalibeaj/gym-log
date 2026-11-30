import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ExercisesServiceError, type Exercise } from '@/features/exercises/api';
import {
  useDeleteExercise,
  useExerciseInUse,
  useSetExerciseArchived,
} from '@/features/exercises/queries';
import { useExerciseOnDevice } from '@/features/workout/store';

function message(error: unknown, fallback: string) {
  return error instanceof ExercisesServiceError ? error.message : fallback;
}

/**
 * Edit + Delete or Archive for an active custom exercise, Restore for an
 * archived one (SPEC 3.4).
 *
 * Delete is only offered when nothing uses the exercise: no split, program or
 * logged workout on the server, and no workout on this phone that hasn't
 * synced. Anything used can only be archived, so history stays intact.
 */
export function CustomExerciseActions({ exercise }: { exercise: Exercise }) {
  if (exercise.archived_at) return <RestoreAction exercise={exercise} />;
  return <ActiveActions exercise={exercise} />;
}

function ActiveActions({ exercise }: { exercise: Exercise }) {
  const onDevice = useExerciseOnDevice(exercise.id);
  // A workout on this phone already decides it: no need to ask the server.
  const inUse = useExerciseInUse(exercise.id, !onDevice);
  const remove = useDeleteExercise();
  const archive = useSetExerciseArchived();

  const used = onDevice || inUse.data === true;
  const known = onDevice || inUse.isSuccess;
  const busy = remove.isPending || archive.isPending;

  const confirmArchive = () =>
    Alert.alert(
      'Archive exercise?',
      `“${exercise.name}” has been used, so it can't be deleted. Archiving hides it from the library and swaps; your programs and history keep showing it. You can restore it from Archived exercises.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          onPress: () =>
            archive.mutate({ id: exercise.id, archived: true }, { onSuccess: () => router.back() }),
        },
      ]
    );

  const confirmDelete = () =>
    Alert.alert(
      'Delete exercise?',
      `“${exercise.name}” hasn't been used anywhere, so it's removed for good, with its note. This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            remove.mutate(exercise.id, {
              onSuccess: (result) => {
                // Used in the meantime (e.g. on another device): the server archived it.
                if (result === 'archived') {
                  Alert.alert(
                    'Exercise archived',
                    'It was used in the meantime, so it was archived instead. Restore it from Archived exercises.'
                  );
                }
                router.back();
              },
            }),
        },
      ]
    );

  let error: string | null = null;
  if (remove.isError) error = message(remove.error, 'Unable to delete the exercise. Try again.');
  else if (archive.isError) error = message(archive.error, 'Unable to archive the exercise. Try again.');
  else if (!known && inUse.isError) {
    error = "Couldn't check whether this exercise is used. Connect to the internet to delete or archive it.";
  }

  let label = 'Checking…';
  if (known) label = used ? 'Archive' : 'Delete';

  return (
    <View className="gap-3">
      {error ? (
        <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <View className="flex-row gap-3">
        <Button
          variant="outline"
          className="min-h-11 flex-1"
          accessibilityLabel="Edit exercise"
          onPress={() => router.push({ pathname: '/exercises/[id]/edit', params: { id: exercise.id } })}>
          <Text>Edit</Text>
        </Button>
        <LoadingButton
          variant={used ? 'secondary' : 'destructive'}
          className="min-h-11 flex-1"
          accessibilityLabel={known ? `${label} exercise` : 'Checking whether this exercise is used'}
          isLoading={busy}
          loadingText={remove.isPending ? 'Deleting…' : 'Archiving…'}
          disabled={!known}
          onPress={used ? confirmArchive : confirmDelete}>
          <Text>{label}</Text>
        </LoadingButton>
      </View>
      {!known && inUse.isError ? (
        <Button
          variant="ghost"
          className="min-h-11"
          accessibilityLabel="Check again"
          onPress={() => void inUse.refetch()}>
          <Text>Check again</Text>
        </Button>
      ) : null}
    </View>
  );
}

function RestoreAction({ exercise }: { exercise: Exercise }) {
  const restore = useSetExerciseArchived();

  let error: string | null = null;
  if (restore.isError) {
    error =
      restore.error instanceof ExercisesServiceError && restore.error.code === 'duplicate_name'
        ? `You already have an exercise called “${exercise.name}”. Rename or archive that one first.`
        : message(restore.error, 'Unable to restore the exercise. Try again.');
  }

  return (
    <View className="gap-3">
      <Text variant="muted">
        This exercise is archived: it’s hidden from the library and swaps. Restore it to use it again.
      </Text>
      {error ? (
        <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <LoadingButton
        className="min-h-11"
        accessibilityLabel="Restore exercise"
        isLoading={restore.isPending}
        loadingText="Restoring…"
        onPress={() => restore.mutate({ id: exercise.id, archived: false })}>
        <Text>Restore</Text>
      </LoadingButton>
    </View>
  );
}
