import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ScrollView } from 'react-native';

import { Text } from '@/components/ui/text';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ProfileServiceError, type Profile, type ProfileUpdate } from '@/features/profile/api';
import {
  ChoiceRow,
  InfoRow,
  LinkRow,
  SettingsSection,
  SwitchRow,
} from '@/features/profile/components/SettingRows';
import { useProfileQuery, useUpdateProfile } from '@/features/profile/queries';
import { REST_OPTIONS, WEIGHT_STEP_OPTIONS } from '@/features/profile/schemas';
import { ErrorView, InlineError, LoadingView } from '@/features/programs/components/StateViews';
import { restLabel } from '@/features/programs/schedule';

const UNIT_OPTIONS = [
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
] as const;

const ALERT_OPTIONS = [
  { value: 'both', label: 'Both' },
  { value: 'sound', label: 'Sound' },
  { value: 'vibration', label: 'Vibration' },
] as const;

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

const REST_CHOICES = REST_OPTIONS.map((seconds) => ({ value: seconds, label: restLabel(seconds) }));

/** Keeps the current value selectable even if it isn't one of the usual choices. */
function withCurrent<T extends number>(options: { value: T; label: string }[], current: T, label: string) {
  return options.some((option) => option.value === current)
    ? options
    : [...options, { value: current, label }].sort((a, b) => a.value - b.value);
}

/** Settings (SPEC 3.2). Every change is saved right away. */
export function SettingsScreen() {
  const profile = useProfileQuery();
  const update = useUpdateProfile();
  const { user } = useAuth();

  if (profile.isPending) return <LoadingView label="Loading your settings…" />;
  if (profile.isError && !profile.data) {
    return (
      <ErrorView
        message="Your settings couldn't be loaded. Check your connection and try again."
        onRetry={() => void profile.refetch()}
      />
    );
  }

  const settings: Profile = profile.data;
  const save = (change: ProfileUpdate) => update.mutate(change);

  const stepChoices = withCurrent(
    WEIGHT_STEP_OPTIONS[settings.unit].map((step) => ({ value: step, label: `${step} ${settings.unit}` })),
    settings.weight_step,
    `${settings.weight_step} ${settings.unit}`
  );
  const restChoices = withCurrent(
    REST_CHOICES,
    settings.default_rest_seconds,
    restLabel(settings.default_rest_seconds)
  );

  const saveError = update.isError
    ? update.error instanceof ProfileServiceError
      ? update.error.message
      : "Your change couldn't be saved. Try again."
    : null;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-6 px-4 pb-10 pt-4"
      keyboardShouldPersistTaps="handled">
      <Text variant="h3">Settings</Text>
      <InlineError message={saveError} />

      <SettingsSection title="Workout">
        <ChoiceRow
          label="Units"
          description="Weights are saved in kg and shown in your unit."
          options={UNIT_OPTIONS}
          value={settings.unit}
          onChange={(unit) => save({ unit })}
        />
        <ChoiceRow
          label="Default rest time"
          description="Used for exercises you add to a day."
          options={restChoices}
          value={settings.default_rest_seconds}
          onChange={(seconds) => save({ default_rest_seconds: seconds })}
        />
        <ChoiceRow
          label="Weight step"
          description="How much the − and + buttons change the weight."
          options={stepChoices}
          value={settings.weight_step}
          onChange={(step) => save({ weight_step: step })}
        />
        <SwitchRow
          label="Show RIR field"
          description="Reps in reserve, for each set."
          value={settings.show_rir}
          onChange={(value) => save({ show_rir: value })}
        />
        <SwitchRow
          label="Show set type field"
          description="Warm-up, working or drop set."
          value={settings.show_set_type}
          onChange={(value) => save({ show_set_type: value })}
        />
        <SwitchRow
          label="Keep screen on during workout"
          value={settings.keep_awake}
          onChange={(value) => save({ keep_awake: value })}
        />
        <ChoiceRow
          label="Rest timer alert"
          options={ALERT_OPTIONS}
          value={settings.timer_alert}
          onChange={(alert) => save({ timer_alert: alert })}
        />
      </SettingsSection>

      <SettingsSection title="Appearance">
        <ChoiceRow
          label="Theme"
          options={THEME_OPTIONS}
          value={settings.theme}
          onChange={(theme) => save({ theme })}
        />
      </SettingsSection>

      <SettingsSection title="Account">
        <LinkRow
          label="Account"
          description={user?.email ?? undefined}
          onPress={() => router.push('/settings/account')}
        />
      </SettingsSection>

      <SettingsSection title="About">
        <InfoRow label="App version" value={Constants.expoConfig?.version ?? 'Unknown'} />
      </SettingsSection>
    </ScrollView>
  );
}
