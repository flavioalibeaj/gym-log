import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import type { TrackingType } from '@/features/exercises/schemas';
import type { Profile } from '@/features/profile/api';
import { formatDuration } from '@/features/workout/format';
import {
  parseDecimalInput,
  parseDurationInput,
  parseRepsInput,
  parseRirInput,
  SET_TYPES,
  type LocalSet,
  type SetType,
} from '@/features/workout/schemas';
import type { SetPatch } from '@/features/workout/session';
import { formatWeight, fromDisplayWeight, toDisplayWeight } from '@/features/workout/units';
import { cn } from '@/lib/utils';

type SetRowProps = {
  set: LocalSet;
  exerciseName: string;
  trackingType: TrackingType;
  profile: Profile;
  onChange: (patch: SetPatch) => void;
  onToggleComplete: () => void;
  onEditNote: () => void;
};

const SET_TYPE_LABELS: Record<SetType, string> = { warmup: 'Warm-up', working: 'Working', drop: 'Drop' };

const WEIGHT_LABELS: Partial<Record<TrackingType, string>> = {
  weight_reps: 'weight',
  bodyweight_reps: 'added weight',
  assisted_reps: 'assistance',
};

/**
 * One set: the fields for the exercise's tracking type, rep markers, optional
 * RIR / set type, a note and ✓. Every change is saved right away.
 *
 * The text fields keep what's typed (e.g. "82." while typing 82.5) and store
 * the parsed value; invalid text simply isn't stored.
 */
export function SetRow({
  set,
  exerciseName,
  trackingType,
  profile,
  onChange,
  onToggleComplete,
  onEditNote,
}: SetRowProps) {
  const label = `${exerciseName} set ${set.setNumber}`;
  const unit = profile.unit;
  const done = set.completedAt !== null;

  const [weightText, setWeightText] = useState(() =>
    set.weightKg === null ? '' : formatWeight(set.weightKg, unit)
  );
  const [repsText, setRepsText] = useState(() => (set.reps === null ? '' : String(set.reps)));
  const [durationText, setDurationText] = useState(() =>
    set.durationSeconds === null ? '' : formatDuration(set.durationSeconds).replace(/s$/, '')
  );
  const [distanceText, setDistanceText] = useState(() =>
    set.distanceM === null ? '' : String(set.distanceM / 1000)
  );
  const [rirText, setRirText] = useState(() => (set.rir === null ? '' : String(set.rir)));

  const usesWeight = trackingType in WEIGHT_LABELS;
  const usesReps = trackingType !== 'time' && trackingType !== 'distance_time';
  const usesDistance = trackingType === 'distance_time';

  const changeWeight = (text: string) => {
    setWeightText(text);
    const value = parseDecimalInput(text);
    if (value !== undefined) onChange({ weightKg: value === null ? null : fromDisplayWeight(value, unit) });
  };

  const stepWeight = (direction: 1 | -1) => {
    const current = set.weightKg === null ? 0 : toDisplayWeight(set.weightKg, unit);
    const next = Math.max(0, Math.round((current + direction * profile.weight_step) * 100) / 100);
    setWeightText(String(next));
    onChange({ weightKg: fromDisplayWeight(next, unit) });
  };

  const changeReps = (text: string) => {
    const parsed = parseRepsInput(text);
    if (!parsed) {
      setRepsText(text);
      return;
    }
    // Typed markers ("10f?") turn the toggles on and are stripped from the field.
    setRepsText(parsed.reps === null ? '' : String(parsed.reps));
    const patch: SetPatch = { reps: parsed.reps };
    if (parsed.failed) patch.failedLastRep = true;
    if (parsed.uncertain) patch.repsUncertain = true;
    onChange(patch);
  };

  const changeDuration = (text: string) => {
    setDurationText(text);
    const value = parseDurationInput(text);
    if (value !== undefined) onChange({ durationSeconds: value });
  };

  const changeDistance = (text: string) => {
    setDistanceText(text);
    const km = parseDecimalInput(text);
    if (km !== undefined) onChange({ distanceM: km === null ? null : Math.round(km * 1000) });
  };

  const changeRir = (text: string) => {
    setRirText(text);
    const value = parseRirInput(text);
    if (value !== undefined) onChange({ rir: value });
  };

  const cycleSetType = () => {
    const order: (SetType | null)[] = [null, ...SET_TYPES];
    const next = order[(order.indexOf(set.setType) + 1) % order.length];
    onChange({ setType: next });
  };

  const canFail = set.reps !== null && set.reps >= 1;

  const markers = usesReps ? (
    <View className="flex-row justify-center gap-1">
      <MarkerToggle
        label={`${label} failed last rep`}
        text="F"
        active={set.failedLastRep}
        disabled={!canFail}
        onPress={() => onChange({ failedLastRep: !set.failedLastRep })}
      />
      <MarkerToggle
        label={`${label} unsure of reps`}
        text="?"
        active={set.repsUncertain}
        onPress={() => onChange({ repsUncertain: !set.repsUncertain })}
      />
    </View>
  ) : null;

  return (
    <View className={cn('gap-1 rounded-lg py-2', done && 'bg-primary/10')}>
      {/* Line 1: the values and the check, in the columns of SetColumnsHeader. */}
      <View className={ROW}>
        <Text
          className={cn(COLUMN_SET, 'text-center font-semibold')}
          accessibilityLabel={`Set ${set.setNumber}`}>
          {set.setNumber}
        </Text>

        <View className={cn(COLUMN_MAIN, 'flex-row items-center gap-1')}>
          {usesWeight ? (
            <>
              <StepButton label={`${label} less weight`} text="−" onPress={() => stepWeight(-1)} />
              <Input
                accessibilityLabel={`${label} ${WEIGHT_LABELS[trackingType]}`}
                className={FIELD}
                keyboardType="decimal-pad"
                value={weightText}
                onChangeText={changeWeight}
                selectTextOnFocus
              />
              <StepButton label={`${label} more weight`} text="+" onPress={() => stepWeight(1)} />
            </>
          ) : null}
          {usesDistance ? (
            <Input
              accessibilityLabel={`${label} distance in km`}
              className={FIELD}
              keyboardType="decimal-pad"
              value={distanceText}
              onChangeText={changeDistance}
              selectTextOnFocus
            />
          ) : null}
          {trackingType === 'time' ? (
            <Input
              accessibilityLabel={`${label} duration`}
              className={FIELD}
              keyboardType="numbers-and-punctuation"
              placeholder="m:ss"
              value={durationText}
              onChangeText={changeDuration}
              selectTextOnFocus
            />
          ) : null}
        </View>

        <View className={cn(COLUMN_SIDE, 'flex-row')}>
          {usesReps ? (
            <Input
              accessibilityLabel={`${label} reps`}
              className={FIELD}
              keyboardType="default"
              autoCapitalize="none"
              autoCorrect={false}
              value={repsText}
              onChangeText={changeReps}
              selectTextOnFocus
            />
          ) : null}
          {trackingType === 'distance_time' ? (
            <Input
              accessibilityLabel={`${label} duration`}
              className={FIELD}
              keyboardType="numbers-and-punctuation"
              placeholder="m:ss"
              value={durationText}
              onChangeText={changeDuration}
              selectTextOnFocus
            />
          ) : null}
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Complete ${label}`}
          accessibilityState={{ checked: done }}
          onPress={onToggleComplete}
          className={cn(
            COLUMN_DONE,
            'h-11 items-center justify-center rounded-md border',
            done ? 'border-primary bg-primary' : 'border-input bg-background active:bg-accent'
          )}>
          <Text
            className={cn(
              'text-lg font-bold',
              done ? 'text-primary-foreground' : 'text-muted-foreground'
            )}>
            ✓
          </Text>
        </Pressable>
      </View>

      {/* Line 2: note / RIR / set type, and the rep markers right under the reps field. */}
      <View className={ROW}>
        <View className={COLUMN_SET} />
        <View className={cn(COLUMN_MAIN, 'flex-row flex-wrap items-center gap-2')}>
          <SmallButton
            label={set.note ? `${label} note: ${set.note}` : `Add a note to ${label}`}
            text={set.note ? `Note: ${set.note}` : '+ Note'}
            active={!!set.note}
            onPress={onEditNote}
          />
          {profile.show_rir ? (
            <View className="flex-row items-center gap-1">
              <Text variant="muted" className="text-sm">
                RIR
              </Text>
              <Input
                accessibilityLabel={`${label} reps in reserve`}
                className="h-11 w-11 px-1 text-center"
                keyboardType="number-pad"
                value={rirText}
                onChangeText={changeRir}
                selectTextOnFocus
              />
            </View>
          ) : null}
          {profile.show_set_type ? (
            <SmallButton
              label={`${label} set type: ${set.setType ? SET_TYPE_LABELS[set.setType] : 'none'}`}
              text={set.setType ? SET_TYPE_LABELS[set.setType] : 'Type'}
              active={set.setType !== null}
              onPress={cycleSetType}
            />
          ) : null}
        </View>
        <View className={COLUMN_SIDE}>{markers}</View>
        <View className={COLUMN_DONE} />
      </View>
    </View>
  );
}

// Shared by the header and the rows, so the labels line up with the fields.
const ROW = 'flex-row items-center gap-2 px-2';
const COLUMN_SET = 'w-6';
const COLUMN_MAIN = 'min-w-0 flex-1';
const COLUMN_SIDE = 'w-16';
const COLUMN_DONE = 'w-11';
const FIELD = 'h-11 min-w-0 flex-1 px-1 text-center';

const MAIN_LABELS: Record<TrackingType, (unit: string) => string> = {
  weight_reps: (unit) => unit,
  bodyweight_reps: (unit) => `+${unit}`,
  assisted_reps: (unit) => `−${unit} assist`,
  time: () => 'Time',
  distance_time: () => 'km',
};

const SIDE_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Reps',
  bodyweight_reps: 'Reps',
  assisted_reps: 'Reps',
  time: '',
  distance_time: 'Time',
};

type SetColumnsHeaderProps = { trackingType: TrackingType; unit: string };

/** "Set · kg · Reps" once above an exercise's set rows. */
export function SetColumnsHeader({ trackingType, unit }: SetColumnsHeaderProps) {
  return (
    <View
      className={ROW}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Text variant="muted" className={cn(COLUMN_SET, 'text-center text-xs')}>
        Set
      </Text>
      <Text variant="muted" className={cn(COLUMN_MAIN, 'text-center text-xs')}>
        {MAIN_LABELS[trackingType](unit)}
      </Text>
      <Text variant="muted" className={cn(COLUMN_SIDE, 'text-center text-xs')}>
        {SIDE_LABELS[trackingType]}
      </Text>
      <View className={COLUMN_DONE} />
    </View>
  );
}

function StepButton({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-11 w-9 items-center justify-center rounded-md bg-secondary active:bg-accent">
      <Text className="text-lg font-semibold">{text}</Text>
    </Pressable>
  );
}

type MarkerToggleProps = {
  label: string;
  text: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** F / ? rep markers (SPEC 3.8): small toggles next to the reps field, always visible. */
function MarkerToggle({ label, text, active, disabled, onPress }: MarkerToggleProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: active, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ left: 4, right: 4 }}
      className={cn(
        'h-11 w-[30px] items-center justify-center rounded-md border',
        active ? 'border-primary bg-primary' : 'border-input bg-background',
        disabled && 'opacity-40'
      )}>
      <Text className={cn('font-bold', active ? 'text-primary-foreground' : 'text-muted-foreground')}>
        {text}
      </Text>
    </Pressable>
  );
}

type SmallButtonProps = { label: string; text: string; active: boolean; onPress: () => void };

function SmallButton({ label, text, active, onPress }: SmallButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={cn(
        'min-h-11 max-w-full justify-center rounded-full border px-3',
        active ? 'border-primary/50 bg-primary/10' : 'border-border'
      )}>
      <Text className="text-sm" numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}
