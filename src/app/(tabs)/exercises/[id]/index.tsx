import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { CustomExerciseActions } from '@/features/exercises/components/CustomExerciseActions';
import { ExerciseNoteEditor } from '@/features/exercises/components/ExerciseNoteEditor';
import { equipmentLabel, TRACKING_TYPE_LABELS } from '@/features/exercises/labels';
import {
  useExercise,
  useMuscleGroups,
  useRecordExerciseView,
} from '@/features/exercises/queries';
import { exerciseIdParamSchema } from '@/features/exercises/schemas';
import { ExerciseHistory } from '@/features/history/components/ExerciseHistory';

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
          <Text variant="h3">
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
            <ExerciseHistory exerciseId={id} trackingType={data.tracking_type} />
          </CardContent>
        </Card>

        {isCustom ? <CustomExerciseActions exercise={data} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
