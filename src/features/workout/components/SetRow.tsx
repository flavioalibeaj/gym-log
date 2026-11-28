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
  const usesDuration = trackingType === 'time' || trackingType === 'distance_time';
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

  return (
    <View className={cn('gap-2 rounded-lg px-2 py-2', done && 'bg-primary/10')}>
      <View className="flex-row items-center gap-2">
        <Text className="w-6 text-center font-semibold" accessibilityLabel={`Set ${set.setNumber}`}>
          {set.setNumber}
        </Text>

        {usesWeight ? (
          <View className="flex-1 flex-row items-center gap-1">
            <StepButton label={`${label} less weight`} text="−" onPress={() => stepWeight(-1)} />
            <Input
              accessibilityLabel={`${label} ${WEIGHT_LABELS[trackingType]}`}
              className="h-11 min-w-0 flex-1 px-2 text-center"
              keyboardType="decimal-pad"
              placeholder={unit}
              value={weightText}
              onChangeText={changeWeight}
              selectTextOnFocus
            />
            <StepButton label={`${label} more weight`} text="+" onPress={() => stepWeight(1)} />
          </View>
        ) : null}

        {usesDistance ? (
          <Input
            accessibilityLabel={`${label} distance in km`}
            className="h-11 min-w-0 flex-1 px-2 text-center"
            keyboardType="decimal-pad"
            placeholder="km"
            value={distanceText}
            onChangeText={changeDistance}
            selectTextOnFocus
          />
        ) : null}

        {usesDuration ? (
          <Input
            accessibilityLabel={`${label} duration`}
            className="h-11 min-w-0 flex-1 px-2 text-center"
            keyboardType="numbers-and-punctuation"
            placeholder="m:ss"
            value={durationText}
            onChangeText={changeDuration}
            selectTextOnFocus
          />
        ) : null}

        {usesReps ? (
          <View className="flex-row items-center gap-1">
            <Input
              accessibilityLabel={`${label} reps`}
              className="h-11 w-14 px-1 text-center"
              keyboardType="default"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="reps"
              value={repsText}
              onChangeText={changeReps}
              selectTextOnFocus
            />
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
        ) : null}

        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Complete ${label}`}
          accessibilityState={{ checked: done }}
          onPress={onToggleComplete}
          className={cn(
            'h-11 w-11 items-center justify-center rounded-md border',
            done ? 'border-primary bg-primary' : 'border-input bg-background active:bg-accent'
          )}>
          <Text className={cn('text-lg font-bold', done ? 'text-primary-foreground' : 'text-muted-foreground')}>
            ✓
          </Text>
        </Pressable>
      </View>

      <View className="flex-row flex-wrap items-center gap-2 pl-8">
        {profile.show_rir ? (
          <View className="flex-row items-center gap-1">
            <Text variant="muted">RIR</Text>
            <Input
              accessibilityLabel={`${label} reps in reserve`}
              className="h-11 w-12 px-1 text-center"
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
            text={set.setType ? SET_TYPE_LABELS[set.setType] : 'Set type'}
            active={set.setType !== null}
            onPress={cycleSetType}
          />
        ) : null}
        <SmallButton
          label={set.note ? `${label} note: ${set.note}` : `Add a note to ${label}`}
          text={set.note ? `Note: ${set.note}` : '+ Note'}
          active={!!set.note}
          onPress={onEditNote}
        />
      </View>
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
      className={cn(
        'h-11 w-8 items-center justify-center rounded-md border',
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
