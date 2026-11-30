import { router } from 'expo-router';
import { Alert, ScrollView, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import type { Program } from '@/features/programs/api';
import { PlanExerciseSummary } from '@/features/programs/components/PlanExerciseRow';
import { InlineError } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import {
  useActivateProgram,
  useDeleteProgram,
  useFindActiveProgram,
  useRevertProgram,
  useSetTotalWeeks,
} from '@/features/programs/queries';
import {
  EXTEND_CHOICES,
  extendWeeks,
  formatDate,
  SCHEDULE_MODE_LABELS,
  toIsoDate,
  weekdayShort,
  weeksLabel,
} from '@/features/programs/schedule';
import { MAX_WEEKS, type ProgramStatus } from '@/features/programs/schemas';

const STATUS_LABELS: Record<ProgramStatus, string> = {
  active: 'Active',
  saved: 'Saved copy',
  completed: 'Completed',
};

function startVerb(program: Program, today: string) {
  if (program.status !== 'active') return 'last started';
  return program.start_date && program.start_date > today ? 'starts' : 'started';
}

type ProgramViewProps = {
  program: Program;
  /** Header content above the program, e.g. a screen title. */
  header?: React.ReactNode;
};

/** A program with its days, notes and every program action. */
export function ProgramView({ program, header }: ProgramViewProps) {
  const isActive = program.status === 'active';
  const programId = program.id;

  const summary = [
    weeksLabel(program.total_weeks),
    program.start_date ? `${startVerb(program, toIsoDate(new Date()))} ${formatDate(program.start_date)}` : null,
    SCHEDULE_MODE_LABELS[program.schedule_mode],
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="mx-auto w-full max-w-xl gap-5 px-5 pb-12 pt-5">
      {header}
      <View className="gap-2">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="h3" className="shrink">
            {program.name}
          </Text>
          <Badge variant={isActive ? 'default' : 'secondary'}>
            <Text>{STATUS_LABELS[program.status]}</Text>
          </Badge>
        </View>
        <Text variant="muted">{summary}</Text>
      </View>

      {program.status !== 'active' ? <InactiveActions program={program} /> : null}

      {program.days.map((day) => (
        <Card key={day.id} className="gap-4 py-4">
          <CardHeader className="flex-row items-center justify-between gap-3 px-4">
            <View className="flex-1 gap-1">
              <CardTitle>{day.name}</CardTitle>
              {program.schedule_mode === 'fixed_weekdays' ? (
                <Text variant="muted">{weekdayShort(day.weekday) ?? 'No weekday'}</Text>
              ) : null}
            </View>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              accessibilityLabel={`Customize ${day.name}`}
              onPress={() =>
                router.push({
                  pathname: '/program/day',
                  params: { kind: 'program', planId: programId, dayId: day.id },
                })
              }>
              <Text>Customize</Text>
            </Button>
          </CardHeader>
          <CardContent className="gap-3 px-4">
            {day.exercises.length === 0 ? (
              <Text variant="muted">No exercises.</Text>
            ) : (
              day.exercises.map((slot) => <PlanExerciseSummary key={slot.id} slot={slot} />)
            )}
          </CardContent>
        </Card>
      ))}

      <Card className="gap-3 py-4">
        <CardHeader className="flex-row items-center justify-between gap-3 px-4">
          <CardTitle>Notes</CardTitle>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            accessibilityLabel="Edit name and notes"
            onPress={() =>
              router.push({ pathname: '/program/[programId]/edit', params: { programId } })
            }>
            <Text>Edit</Text>
          </Button>
        </CardHeader>
        <CardContent className="px-4">
          <Text variant={program.notes ? 'default' : 'muted'}>{program.notes ?? 'No notes yet.'}</Text>
        </CardContent>
      </Card>

      <ExtendCard program={program} />

      <View className="gap-3">
        <Button
          variant="outline"
          className="min-h-11"
          accessibilityLabel="Change schedule"
          onPress={() =>
            router.push({ pathname: '/program/[programId]/schedule', params: { programId } })
          }>
          <Text>Schedule &amp; day order</Text>
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          accessibilityLabel="Save a copy"
          onPress={() =>
            router.push({ pathname: '/program/[programId]/duplicate', params: { programId } })
          }>
          <Text>Save a copy</Text>
        </Button>
        {program.template_id ? <RevertButton program={program} /> : null}
        {isActive ? (
          <>
            <Button
              variant="outline"
              className="min-h-11"
              accessibilityLabel="Saved copies"
              onPress={() => router.push('/program/saved')}>
              <Text>Saved copies</Text>
            </Button>
            <Button
              variant="ghost"
              className="min-h-11"
              accessibilityLabel="Choose another split"
              onPress={() => router.push('/program/splits')}>
              <Text>Choose another split</Text>
            </Button>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function ExtendCard({ program }: { program: Program }) {
  const setWeeks = useSetTotalWeeks(program.id);
  const atMax = program.total_weeks >= MAX_WEEKS;

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>Extend</CardTitle>
      </CardHeader>
      <CardContent className="gap-3 px-4">
        <Text variant="muted">
          {atMax
            ? `${weeksLabel(program.total_weeks)}, the maximum.`
            : `Now ${weeksLabel(program.total_weeks)}. Add weeks:`}
        </Text>
        {!atMax ? (
          <View className="flex-row flex-wrap gap-2">
            {EXTEND_CHOICES.map((weeks) => (
              <Chip
                key={weeks}
                label={`+${weeks}`}
                accessibilityLabel={`Add ${weeksLabel(weeks)}`}
                selected={false}
                disabled={setWeeks.isPending}
                onPress={() => setWeeks.mutate(extendWeeks(program.total_weeks, weeks))}
              />
            ))}
          </View>
        ) : null}
        <InlineError
          message={
            setWeeks.isError
              ? errorMessage(setWeeks.error, 'Unable to extend the program. Try again.')
              : null
          }
        />
      </CardContent>
    </Card>
  );
}

function RevertButton({ program }: { program: Program }) {
  const revert = useRevertProgram(program.id);
  const copyName = `${program.name} (before revert)`.slice(0, 100);

  const run = (saveCopyAs: string | null) =>
    revert.mutate(
      { saveCopyAs },
      {
        onSuccess: () =>
          Alert.alert(
            'Program reverted',
            saveCopyAs
              ? `Your previous version was saved as “${saveCopyAs}”.`
              : 'Your program matches the original split again.'
          ),
      }
    );

  const confirm = () =>
    Alert.alert(
      'Revert to original?',
      'Your days and exercises are replaced with a fresh copy of the split. Logged workouts stay as they are. Save a copy of your current version first?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Revert', style: 'destructive', onPress: () => run(null) },
        { text: 'Save copy & revert', onPress: () => run(copyName) },
      ]
    );

  return (
    <View className="gap-2">
      <InlineError
        message={
          revert.isError ? errorMessage(revert.error, 'Unable to revert the program. Try again.') : null
        }
      />
      <LoadingButton
        variant="outline"
        className="min-h-11"
        accessibilityLabel="Revert to original"
        isLoading={revert.isPending}
        loadingText="Reverting…"
        onPress={confirm}>
        <Text>Revert to original</Text>
      </LoadingButton>
    </View>
  );
}

function InactiveActions({ program }: { program: Program }) {
  const findActiveProgram = useFindActiveProgram();
  const activate = useActivateProgram();
  const remove = useDeleteProgram();

  const doActivate = () =>
    activate.mutate(
      { id: program.id, startDate: toIsoDate(new Date()) },
      { onSuccess: () => router.dismissTo('/program') }
    );

  const confirmActivate = async () => {
    let current;
    try {
      current = await findActiveProgram();
    } catch (error) {
      activate.reset();
      Alert.alert(
        'Unable to activate',
        errorMessage(error, 'Unable to activate the program. Try again.')
      );
      return;
    }
    if (!current) {
      doActivate();
      return;
    }
    Alert.alert(
      'End your current program?',
      `“${current.name}” will be marked completed and “${program.name}” starts today.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Activate', onPress: doActivate },
      ]
    );
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete program?',
      `“${program.name}” will be deleted. Workouts you logged with it stay in your history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => remove.mutate(program.id, { onSuccess: () => router.back() }),
        },
      ]
    );

  const error = activate.isError
    ? errorMessage(activate.error, 'Unable to activate the program. Try again.')
    : remove.isError
      ? errorMessage(remove.error, 'Unable to delete the program. Try again.')
      : null;

  return (
    <View className="gap-3">
      <InlineError message={error} />
      <View className="flex-row gap-3">
        <LoadingButton
          className="min-h-11 flex-1"
          accessibilityLabel="Activate program"
          isLoading={activate.isPending}
          loadingText="Activating…"
          disabled={remove.isPending}
          onPress={() => void confirmActivate()}>
          <Text>Activate</Text>
        </LoadingButton>
        <LoadingButton
          variant="destructive"
          className="min-h-11 flex-1"
          accessibilityLabel="Delete program"
          isLoading={remove.isPending}
          loadingText="Deleting…"
          disabled={activate.isPending}
          onPress={confirmDelete}>
          <Text>Delete</Text>
        </LoadingButton>
      </View>
    </View>
  );
}
