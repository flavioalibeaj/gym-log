import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { ExercisesServiceError } from '@/features/exercises/api';
import { ExerciseNoteEditor } from '@/features/exercises/components/ExerciseNoteEditor';
import { equipmentLabel, TRACKING_TYPE_LABELS } from '@/features/exercises/labels';
import {
  useDeleteExercise,
  useExercise,
  useMuscleGroups,
  useRecordExerciseView,
} from '@/features/exercises/queries';
import { exerciseIdParamSchema } from '@/features/exercises/schemas';

export default function ExerciseDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = exerciseIdParamSchema.safeParse(params.id);

  if (!id.success) return <NotFound />;
  return <ExerciseDetail id={id.data} />;
}

function NotFound() {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
      <Text className="text-center">This exercise doesn&apos;t exist anymore.</Text>
      <Button variant="outline" accessibilityLabel="Go back" onPress={() => router.back()}>
        <Text>Go back</Text>
      </Button>
    </View>
  );
}

function ExerciseDetail({ id }: { id: string }) {
  const exercise = useExercise(id);
  const muscleGroups = useMuscleGroups();
  const recordView = useRecordExerciseView();
  const remove = useDeleteExercise();
  const recordedId = useRef<string | null>(null);

  const data = exercise.data;
  const canRecord = Boolean(data && !data.archived_at);

  useEffect(() => {
    if (!canRecord || recordedId.current === id) return;
    recordedId.current = id;
    recordView(id);
  }, [canRecord, id, recordView]);

  if (exercise.isPending) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background">
        <ActivityIndicator />
        <Text variant="muted">Loading exercise…</Text>
      </View>
    );
  }

  if (exercise.isError) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
        <Text className="text-center">Couldn&apos;t load this exercise.</Text>
        <Button
          variant="outline"
          accessibilityLabel="Try again"
          onPress={() => void exercise.refetch()}>
          <Text>Try again</Text>
        </Button>
      </View>
    );
  }

  if (!data) return <NotFound />;

  const isCustom = data.user_id !== null;
  const muscleGroupName = muscleGroups.data?.find((group) => group.id === data.muscle_group_id)?.name;
  const details = [
    { label: 'Muscle group', value: muscleGroupName ?? '—' },
    { label: 'Equipment', value: equipmentLabel(data.equipment) ?? 'None' },
    { label: 'Tracks', value: TRACKING_TYPE_LABELS[data.tracking_type] },
  ];

  const confirmDelete = () => {
    Alert.alert(
      'Delete exercise?',
      `“${data.name}” will be removed. If it's used in a program or a logged workout, it's archived instead, so your history stays intact.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            remove.mutate(id, {
              onSuccess: (result) => {
                if (result === 'archived') {
                  Alert.alert(
                    'Exercise archived',
                    "It's hidden from the library. Your programs and history still show it."
                  );
                }
                router.back();
              },
            }),
        },
      ]
    );
  };

  let deleteError: string | null = null;
  if (remove.isError) {
    deleteError =
      remove.error instanceof ExercisesServiceError
        ? remove.error.message
        : 'Unable to delete the exercise. Try again.';
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: data.name }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="mx-auto w-full max-w-xl gap-5 px-5 pb-12 pt-5">
        <View className="gap-2">
          <Text variant="h3" accessibilityRole="header">
            {data.name}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {isCustom ? (
              <Badge variant="secondary">
                <Text>Custom</Text>
              </Badge>
            ) : null}
            {data.archived_at ? (
              <Badge variant="outline">
                <Text>Archived</Text>
              </Badge>
            ) : null}
          </View>
        </View>

        <View className="gap-2 rounded-xl border border-border p-4">
          {details.map((item) => (
            <View key={item.label} className="flex-row justify-between gap-3">
              <Text variant="muted">{item.label}</Text>
              <Text className="text-sm font-medium">{item.value}</Text>
            </View>
          ))}
        </View>

        <Card>
          <CardHeader>
            <CardTitle>My notes</CardTitle>
          </CardHeader>
          <CardContent>
            <ExerciseNoteEditor exerciseId={id} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent>
            <Text variant="muted">
              Your sessions and progress chart for this exercise will show here.
            </Text>
          </CardContent>
        </Card>

        {isCustom && !data.archived_at ? (
          <View className="gap-3">
            {deleteError ? (
              <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
                {deleteError}
              </Text>
            ) : null}
            <View className="flex-row gap-3">
              <Button
                variant="outline"
                className="min-h-11 flex-1"
                accessibilityLabel="Edit exercise"
                onPress={() =>
                  router.push({ pathname: '/exercises/[id]/edit', params: { id } })
                }>
                <Text>Edit</Text>
              </Button>
              <LoadingButton
                variant="destructive"
                className="min-h-11 flex-1"
                accessibilityLabel="Delete exercise"
                isLoading={remove.isPending}
                loadingText="Deleting…"
                onPress={confirmDelete}>
                <Text>Delete</Text>
              </LoadingButton>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
