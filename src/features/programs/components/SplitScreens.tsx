import { router, Stack } from 'expo-router';
import { Alert, FlatList, Pressable, ScrollView, SectionList, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import type { PlanDay, ProgramSummary, Split, SplitSummary } from '@/features/programs/api';
import { PlanExerciseSummary } from '@/features/programs/components/PlanExerciseRow';
import { ErrorView, InlineError, LoadingView } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import {
  useAddSplitDay,
  useDeleteSplit,
  usePrograms,
  useRemoveSplitDay,
  useReorderDays,
  useSplits,
} from '@/features/programs/queries';
import { formatDate, weekdayShort, weeksLabel } from '@/features/programs/schedule';

// ---------------------------------------------------------------------------
// Choose a split
// ---------------------------------------------------------------------------

function daysLabel(count: number) {
  return count === 1 ? '1 day' : `${count} days`;
}

export function SplitList() {
  const splits = useSplits();

  if (splits.isPending) return <LoadingView label="Loading splits…" />;
  if (splits.isError) {
    return <ErrorView message="Couldn't load the splits." onRetry={() => void splits.refetch()} />;
  }

  const premade = splits.data.filter((split) => split.user_id === null);
  const own = splits.data.filter((split) => split.user_id !== null);
  const sections = [
    { key: 'premade', title: 'Premade splits', data: premade },
    { key: 'own', title: 'My splits', data: own },
  ];

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-8"
      stickySectionHeadersEnabled={false}
      onRefresh={() => void splits.refetch()}
      refreshing={splits.isRefetching}
      ListHeaderComponent={
        <View className="flex-row items-center justify-between gap-3 px-5 pt-4">
          <Text variant="muted" className="flex-1">
            Starting a split makes your own copy that you can change freely.
          </Text>
          <Button
            variant="outline"
            className="min-h-11"
            accessibilityLabel="New split"
            onPress={() => router.push('/program/splits/new')}>
            <Text>New split</Text>
          </Button>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Text
          accessibilityRole="header"
          className="bg-background px-5 pb-2 pt-5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {section.title}
        </Text>
      )}
      renderSectionFooter={({ section }) => {
        if (section.data.length > 0) return null;
        return (
          <Text variant="muted" className="px-5">
            {section.key === 'own'
              ? 'You haven’t built a split yet. Tap New split to build your own.'
              : 'No premade splits right now. Pull down to refresh.'}
          </Text>
        );
      }}
      renderItem={({ item }) => <SplitRow split={item} />}
    />
  );
}

function SplitRow({ split }: { split: SplitSummary }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={split.name}
      accessibilityHint="Shows the split"
      className="min-h-14 gap-1 border-b border-border px-5 py-3 active:bg-accent"
      onPress={() =>
        router.push({ pathname: '/program/splits/[templateId]', params: { templateId: split.id } })
      }>
      <Text className="font-medium">{split.name}</Text>
      <Text variant="muted">
        {daysLabel(split.dayCount)} · {weeksLabel(split.default_weeks)}
      </Text>
      {split.description ? (
        <Text variant="muted" numberOfLines={2}>
          {split.description}
        </Text>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Split preview: days, saved copies, start
// ---------------------------------------------------------------------------

function DayCard({ day, footer }: { day: PlanDay; footer?: React.ReactNode }) {
  return (
    <Card className="gap-4 py-4">
      <CardHeader className="gap-1 px-4">
        <CardTitle>{day.name}</CardTitle>
        {day.weekday !== null ? <Text variant="muted">{weekdayShort(day.weekday)}</Text> : null}
      </CardHeader>
      <CardContent className="gap-3 px-4">
        {day.exercises.length === 0 ? (
          <Text variant="muted">No exercises.</Text>
        ) : (
          day.exercises.map((slot) => <PlanExerciseSummary key={slot.id} slot={slot} />)
        )}
        {footer}
      </CardContent>
    </Card>
  );
}

export function SplitPreview({ split }: { split: Split }) {
  const programs = usePrograms();
  const remove = useDeleteSplit();
  const isOwn = split.user_id !== null;
  const savedCopies = (programs.data ?? []).filter(
    (program) => program.template_id === split.id && program.status === 'saved'
  );
  const templateId = split.id;

  const confirmDelete = () =>
    Alert.alert(
      'Delete split?',
      `“${split.name}” will be deleted. Programs you started from it keep working, but can't be reverted anymore.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => remove.mutate(split.id, { onSuccess: () => router.back() }),
        },
      ]
    );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="mx-auto w-full max-w-xl gap-5 px-5 pb-12 pt-5">
      <Stack.Screen options={{ title: split.name }} />
      <View className="gap-2">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="h3" className="shrink">
            {split.name}
          </Text>
          {isOwn ? (
            <Badge variant="secondary">
              <Text>Custom</Text>
            </Badge>
          ) : null}
        </View>
        <Text variant="muted">
          {daysLabel(split.days.length)} · {weeksLabel(split.default_weeks)}
        </Text>
        {split.description ? <Text>{split.description}</Text> : null}
      </View>

      <Button
        className="min-h-11"
        accessibilityLabel="Start this split"
        disabled={split.days.length === 0}
        onPress={() =>
          router.push({ pathname: '/program/splits/[templateId]/start', params: { templateId } })
        }>
        <Text>Start this split</Text>
      </Button>
      {split.days.length === 0 ? (
        <Text variant="muted">Add at least one day before starting this split.</Text>
      ) : null}

      {savedCopies.length > 0 ? (
        <View className="gap-2">
          <Text variant="small">Your saved copies</Text>
          {savedCopies.map((program) => (
            <ProgramRow key={program.id} program={program} />
          ))}
        </View>
      ) : null}

      {split.days.map((day) => (
        <DayCard key={day.id} day={day} />
      ))}

      {isOwn ? (
        <View className="gap-3">
          <InlineError
            message={remove.isError ? errorMessage(remove.error, 'Unable to delete the split. Try again.') : null}
          />
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              className="min-h-11 flex-1"
              accessibilityLabel="Edit split"
              onPress={() =>
                router.push({ pathname: '/program/splits/[templateId]/edit', params: { templateId } })
              }>
              <Text>Edit</Text>
            </Button>
            <LoadingButton
              variant="destructive"
              className="min-h-11 flex-1"
              accessibilityLabel="Delete split"
              isLoading={remove.isPending}
              loadingText="Deleting…"
              onPress={confirmDelete}>
              <Text>Delete</Text>
            </LoadingButton>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Split builder: details, days (add, reorder, remove), customize each day
// ---------------------------------------------------------------------------

export function SplitBuilder({ split }: { split: Split }) {
  const ref = { kind: 'split', planId: split.id } as const;
  const addDay = useAddSplitDay(split);
  const removeDay = useRemoveSplitDay();
  const reorder = useReorderDays(ref);
  const templateId = split.id;

  const move = (index: number, direction: -1 | 1) => {
    const ids = split.days.map((day) => day.id);
    const to = index + direction;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    reorder.mutate(ids);
  };

  const confirmRemove = (day: PlanDay) =>
    Alert.alert('Remove day?', `“${day.name}” and its exercises will be removed from this split.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeDay.mutate(day.id) },
    ]);

  const error = addDay.isError
    ? errorMessage(addDay.error, 'Unable to add the day. Try again.')
    : removeDay.isError
      ? errorMessage(removeDay.error, 'Unable to remove the day. Try again.')
      : reorder.isError
        ? errorMessage(reorder.error, 'Unable to reorder the days. Try again.')
        : null;

  return (
    <FlatList
      data={split.days}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="mx-auto w-full max-w-xl gap-4 px-5 pb-12 pt-5"
      ListHeaderComponent={
        <View className="gap-4">
          <View className="flex-row items-center gap-3">
            <View className="flex-1 gap-1">
              <Text variant="h4">{split.name}</Text>
              <Text variant="muted">Suggested {weeksLabel(split.default_weeks)}</Text>
            </View>
            <Button
              variant="outline"
              className="min-h-11"
              accessibilityLabel="Edit split details"
              onPress={() =>
                router.push({
                  pathname: '/program/splits/[templateId]/details',
                  params: { templateId },
                })
              }>
              <Text>Details</Text>
            </Button>
          </View>
          <InlineError message={error} />
        </View>
      }
      ListEmptyComponent={<Text variant="muted">No days yet. Add the first one.</Text>}
      renderItem={({ item, index }) => (
        <DayCard
          day={item}
          footer={
            <View className="flex-row flex-wrap gap-2 pt-2">
              <Button
                size="sm"
                className="min-h-11"
                accessibilityLabel={`Customize ${item.name}`}
                onPress={() =>
                  router.push({
                    pathname: '/program/day',
                    params: { kind: 'split', planId: split.id, dayId: item.id },
                  })
                }>
                <Text>Customize</Text>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 min-w-11"
                accessibilityLabel={`Move ${item.name} up`}
                disabled={index === 0}
                onPress={() => move(index, -1)}>
                <Text>↑</Text>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 min-w-11"
                accessibilityLabel={`Move ${item.name} down`}
                disabled={index === split.days.length - 1}
                onPress={() => move(index, 1)}>
                <Text>↓</Text>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11"
                accessibilityLabel={`Remove ${item.name}`}
                disabled={removeDay.isPending}
                onPress={() => confirmRemove(item)}>
                <Text className="text-destructive">Remove</Text>
              </Button>
            </View>
          }
        />
      )}
      ListFooterComponent={
        <LoadingButton
          variant="outline"
          className="min-h-11"
          accessibilityLabel="Add day"
          isLoading={addDay.isPending}
          loadingText="Adding…"
          onPress={() => addDay.mutate()}>
          <Text>Add day</Text>
        </LoadingButton>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Saved and completed programs
// ---------------------------------------------------------------------------

function ProgramRow({ program }: { program: ProgramSummary }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={program.name}
      accessibilityHint="Opens the program"
      className="min-h-14 gap-1 rounded-xl border border-border px-4 py-3 active:bg-accent"
      onPress={() =>
        router.push({ pathname: '/program/[programId]', params: { programId: program.id } })
      }>
      <Text className="font-medium">{program.name}</Text>
      <Text variant="muted">
        {weeksLabel(program.total_weeks)}
        {program.start_date ? ` · last started ${formatDate(program.start_date)}` : ''}
      </Text>
    </Pressable>
  );
}

export function SavedProgramsList() {
  const programs = usePrograms();

  if (programs.isPending) return <LoadingView label="Loading your programs…" />;
  if (programs.isError) {
    return (
      <ErrorView message="Couldn't load your programs." onRetry={() => void programs.refetch()} />
    );
  }

  const sections = [
    {
      key: 'saved',
      title: 'Saved copies',
      data: programs.data.filter((program) => program.status === 'saved'),
    },
    {
      key: 'completed',
      title: 'Completed',
      data: programs.data.filter((program) => program.status === 'completed'),
    },
  ].filter((section) => section.data.length > 0);

  if (sections.length === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
        <Text className="text-center">No saved copies yet.</Text>
        <Text variant="muted" className="text-center">
          Use Save a copy on your program to keep a version you can activate later.
        </Text>
      </View>
    );
  }

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-2 px-5 pb-8"
      stickySectionHeadersEnabled={false}
      onRefresh={() => void programs.refetch()}
      refreshing={programs.isRefetching}
      renderSectionHeader={({ section }) => (
        <Text
          accessibilityRole="header"
          className="bg-background pb-2 pt-5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => <ProgramRow program={item} />}
    />
  );
}
