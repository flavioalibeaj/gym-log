import { useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { AccessibilityInfo, Pressable, View, type TextInput } from 'react-native';

import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import type { TrackingType } from '@/features/exercises/schemas';
import type { Profile } from '@/features/profile/api';
import { formatDuration, SET_TYPE_LABELS } from '@/features/workout/format';
import {
  parseDecimalInput,
  parseDurationInput,
  parseRepsInput,
  parseRirInput,
  SET_TYPES,
  type LocalSet,
  type SetType,
} from '@/features/workout/schemas';
import { missingSetFields, type SetField, type SetPatch } from '@/features/workout/session';
import { formatWeight, fromDisplayWeight, toDisplayWeight } from '@/features/workout/units';
import { cn } from '@/lib/utils';

type SetRowProps = {
  set: LocalSet;
  exerciseName: string;
  trackingType: TrackingType;
  profile: Profile;
  onChange: (patch: SetPatch) => void;
  onToggleComplete: () => void;
  /** Only the set whose rest is running can be un-ticked (SPEC 3.8). */
  canUntick: boolean;
  /** A later set whose earlier sets aren't all ticked yet: shown, but nothing can be changed (SPEC 3.8). */
  locked: boolean;
  onEditNote: () => void;
};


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
  canUntick,
  locked,
  onEditNote,
}: SetRowProps) {
  const label = `${exerciseName} set ${set.setNumber}`;
  const unit = profile.unit;
  const done = set.completedAt !== null;
  const untickable = done && canUntick;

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

  // After a ✓ tap on an unfinished set: outline its empty fields until they're filled.
  const [showMissing, setShowMissing] = useState(false);
  const missing = showMissing ? missingSetFields(set, trackingType) : [];
  const isMissing = (field: SetField) => missing.includes(field);

  const complete = () => {
    const fields = missingSetFields(set, trackingType);
    if (fields.length > 0) {
      setShowMissing(true);
      AccessibilityInfo.announceForAccessibility(missingMessage(fields, trackingType));
      return;
    }
    setShowMissing(false);
    onToggleComplete();
  };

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
        side="left"
        active={set.failedLastRep}
        disabled={locked || !canFail}
        onPress={() => onChange({ failedLastRep: !set.failedLastRep })}
      />
      <MarkerToggle
        label={`${label} unsure of reps`}
        text="?"
        side="right"
        active={set.repsUncertain}
        disabled={locked}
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
              <StepButton label={`${label} less weight`} text="−" side="left" disabled={locked} onPress={() => stepWeight(-1)} />
              <SetInput
                editable={!locked}
                accessibilityLabel={`${label} ${WEIGHT_LABELS[trackingType]}`}
                className={cn(FIELD, isMissing('weight') && MISSING)}
                keyboardType="decimal-pad"
                value={weightText}
                onChangeText={changeWeight}
              />
              <StepButton label={`${label} more weight`} text="+" side="right" disabled={locked} onPress={() => stepWeight(1)} />
            </>
          ) : null}
          {usesDistance ? (
            <SetInput
              editable={!locked}
              accessibilityLabel={`${label} distance in km`}
              className={cn(FIELD, isMissing('distance') && MISSING)}
              keyboardType="decimal-pad"
              value={distanceText}
              onChangeText={changeDistance}
            />
          ) : null}
          {trackingType === 'time' ? (
            <SetInput
              editable={!locked}
              accessibilityLabel={`${label} duration`}
              className={cn(FIELD, isMissing('duration') && MISSING)}
              keyboardType="numbers-and-punctuation"
              placeholder="m:ss"
              value={durationText}
              onChangeText={changeDuration}
            />
          ) : null}
        </View>

        <View className={cn(COLUMN_SIDE, 'flex-row')}>
          {usesReps ? (
            <SetInput
              editable={!locked}
              accessibilityLabel={`${label} reps`}
              className={cn(FIELD, isMissing('reps') && MISSING)}
              keyboardType="default"
              autoCapitalize="none"
              autoCorrect={false}
              value={repsText}
              onChangeText={changeReps}
            />
          ) : null}
          {trackingType === 'distance_time' ? (
            <SetInput
              editable={!locked}
              accessibilityLabel={`${label} duration`}
              className={cn(FIELD, isMissing('duration') && MISSING)}
              keyboardType="numbers-and-punctuation"
              placeholder="m:ss"
              value={durationText}
              onChangeText={changeDuration}
            />
          ) : null}
        </View>

        {/* Tapping only ticks: a second tap mustn't untick and restart the rest.
            A done set is unticked with a long press, only during its own rest. Both handlers stay attached:
            Pressable reads them on release, after the long press re-rendered the
            row, so a swapped-in onPress would tick the set again right away. */}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Complete ${label}`}
          accessibilityState={{ checked: done, disabled: locked }}
          disabled={locked}
          accessibilityHint={untickable ? 'Long press to mark the set as not done' : undefined}
          accessibilityActions={untickable ? [{ name: 'longpress', label: 'Mark as not done' }] : undefined}
          onAccessibilityAction={(event) => {
            if (untickable && event.nativeEvent.actionName === 'longpress') onToggleComplete();
          }}
          onPress={() => {
            if (!done) complete();
          }}
          onLongPress={() => {
            if (!done) complete();
            else if (canUntick) onToggleComplete();
          }}
          className={cn(
            COLUMN_DONE,
            'h-11 items-center justify-center rounded-md border',
            done ? 'border-primary bg-primary' : 'border-input bg-background active:bg-accent',
            locked && 'opacity-50'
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
            disabled={locked}
            onPress={onEditNote}
          />
          {profile.show_rir ? (
            <View className="flex-row items-center gap-1">
              <Text variant="muted" className="text-sm">
                RIR
              </Text>
              <SetInput
                editable={!locked}
                accessibilityLabel={`${label} reps in reserve`}
                className="h-11 w-11 px-1 text-center"
                keyboardType="number-pad"
                value={rirText}
                onChangeText={changeRir}
              />
            </View>
          ) : null}
          {profile.show_set_type ? (
            <SmallButton
              label={`${label} set type: ${set.setType ? SET_TYPE_LABELS[set.setType] : 'none'}`}
              text={set.setType ? SET_TYPE_LABELS[set.setType] : 'Type'}
              active={set.setType !== null}
              disabled={locked}
              onPress={cycleSetType}
            />
          ) : null}
        </View>
        <View className={COLUMN_SIDE}>{markers}</View>
        <View className={COLUMN_DONE} />
      </View>

      {missing.length > 0 ? (
        <Text className="px-2 text-sm text-destructive">{missingMessage(missing, trackingType)}</Text>
      ) : null}
    </View>
  );
}

const MISSING = 'border-destructive';

const FIELD_NAMES: Record<SetField, string> = {
  weight: 'weight',
  reps: 'reps',
  duration: 'time',
  distance: 'distance',
};

/** "Enter the weight and reps to finish the set." */
function missingMessage(fields: SetField[], trackingType: TrackingType) {
  const names = fields.map((field) =>
    field === 'weight' ? (WEIGHT_LABELS[trackingType] ?? FIELD_NAMES.weight) : FIELD_NAMES[field]
  );
  return `Enter the ${names.join(' and ')} to finish the set.`;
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

/**
 * A set field that selects its text when tapped, so a pre-filled value is
 * typed over. Not `selectTextOnFocus`: on the new architecture that also
 * re-selects after every keystroke, so typing "12" left just "2".
 */
function SetInput({ onFocus, ...props }: ComponentProps<typeof Input>) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <Input
      {...props}
      ref={ref}
      onFocus={(event) => {
        onFocus?.(event);
        const length = props.value?.length ?? 0;
        // After the tap has placed the cursor, or the selection is overwritten.
        // (`?.()`: Jest's TextInput stand-in has no setSelection.)
        requestAnimationFrame(() => ref.current?.setSelection?.(0, length));
      }}
    />
  );
}

type StepButtonProps = {
  label: string;
  text: string;
  /** Which outer side gets the extra hit area (the gap to the next column), so it reaches 44pt. */
  side: 'left' | 'right';
  disabled: boolean;
  onPress: () => void;
};

function StepButton({ label, text, side, disabled, onPress }: StepButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={side === 'left' ? { left: 8 } : { right: 8 }}
      className={cn(
        'h-11 w-9 items-center justify-center rounded-md bg-secondary active:bg-accent',
        disabled && 'opacity-50'
      )}>
      <Text className="text-lg font-semibold">{text}</Text>
    </Pressable>
  );
}

type MarkerToggleProps = {
  label: string;
  text: string;
  /** The outer side gets most of the extra hit area, so the two toggles never overlap. */
  side: 'left' | 'right';
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** F / ? rep markers (SPEC 3.8): small toggles next to the reps field, always visible. */
function MarkerToggle({ label, text, side, active, disabled, onPress }: MarkerToggleProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: active, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={side === 'left' ? { left: 8, right: 2 } : { left: 2, right: 10 }}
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

type SmallButtonProps = { label: string; text: string; active: boolean; disabled: boolean; onPress: () => void };

function SmallButton({ label, text, active, disabled, onPress }: SmallButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'min-h-11 max-w-full justify-center rounded-full border px-3',
        active ? 'border-primary/50 bg-primary/10' : 'border-border',
        disabled && 'opacity-50'
      )}>
      <Text className="text-sm" numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}
