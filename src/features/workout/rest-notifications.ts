import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getExactAlarmPermissionsAsync,
  getPermissionsAsync,
  requestExactAlarmPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Alert, Platform } from 'react-native';

import type { Profile } from '@/features/profile/api';

type TimerAlert = Profile['timer_alert'];

/**
 * The rest timer's "time's up" notification (SPEC 3.8). It's scheduled for
 * the end time, so it fires even when the app is in the background or
 * killed, and cancelled when the rest is skipped or changed.
 *
 * Android channels can't change sound/vibration after they're created, so
 * there's one channel per alert setting.
 */
const CHANNELS: Record<TimerAlert, { id: string; name: string; sound: string | null; vibrate: boolean }> = {
  both: { id: 'rest-timer-both', name: 'Rest timer (sound and vibration)', sound: 'default', vibrate: true },
  sound: { id: 'rest-timer-sound', name: 'Rest timer (sound)', sound: 'default', vibrate: false },
  vibration: { id: 'rest-timer-vibration', name: 'Rest timer (vibration)', sound: null, vibrate: true },
};

let setUp: Promise<void> | null = null;

/**
 * Sets up the channels and the foreground handler, and asks for permission
 * once per launch. Resolves to whether notifications are allowed *now*: the
 * permission is checked every time, so turning it on in Settings works
 * without restarting the app.
 */
export async function prepareRestNotifications(): Promise<boolean> {
  setUp ??= (async () => {
    try {
      setNotificationHandler({
        handleNotification: async () => ({
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });

      if (Platform.OS === 'android') {
        // Android 13+ only shows the permission prompt once a channel exists.
        await Promise.all(
          Object.values(CHANNELS).map((channel) =>
            setNotificationChannelAsync(channel.id, {
              name: channel.name,
              importance: AndroidImportance.HIGH,
              sound: channel.sound,
              enableVibrate: channel.vibrate,
              vibrationPattern: channel.vibrate ? [0, 400, 200, 400] : null,
            })
          )
        );
      }

      const current = await getPermissionsAsync();
      if (!current.granted && current.canAskAgain) await requestPermissionsAsync();
    } catch (error) {
      if (__DEV__) console.warn('[workout] Unable to set up notifications', error);
    }
  })();
  await setUp;

  try {
    const { granted } = await getPermissionsAsync();
    if (granted) void ensureExactAlarms();
    return granted;
  } catch (error) {
    if (__DEV__) console.warn('[workout] Notifications are unavailable', error);
    return false;
  }
}

const EXACT_ALARM_ASKED_KEY = 'gymlog:exact-alarm-asked';

function storage() {
  return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
}

/**
 * Android 12+: without exact alarms the notification can arrive minutes late.
 * The app declares USE_EXACT_ALARM (granted automatically on Android 13+) and
 * SCHEDULE_EXACT_ALARM (on by default on Android 12). If the user has turned
 * it off anyway, explain once and open the system setting.
 */
async function ensureExactAlarms() {
  if (Platform.OS !== 'android') return;
  try {
    const exact = await getExactAlarmPermissionsAsync();
    if (exact.granted || !exact.canAskAgain) return;
    if (storage()?.getItem(EXACT_ALARM_ASKED_KEY)) return;
    storage()?.setItem(EXACT_ALARM_ASKED_KEY, '1');
    Alert.alert(
      'Allow exact alarms?',
      'Then the rest timer notification arrives right on time. Without it, Android may deliver it a little late.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void requestExactAlarmPermissionsAsync().catch(() => {}) },
      ]
    );
  } catch (error) {
    if (__DEV__) console.warn('[workout] Unable to check exact alarms', error);
  }
}

/** Schedules the "rest is over" notification. Returns its id, or null without permission. */
export async function scheduleRestEnd(endsAt: string, alert: TimerAlert): Promise<string | null> {
  const allowed = await prepareRestNotifications();
  if (!allowed) return null;
  const channel = CHANNELS[alert];
  try {
    return await scheduleNotificationAsync({
      content: {
        title: 'Rest is over',
        body: 'Time for your next set.',
        sound: channel.sound ? 'default' : false,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: new Date(endsAt),
        channelId: channel.id,
        // Android: an alarm-clock alarm, which the system and battery savers never delay.
        // Falls back to best effort without the exact-alarm permission. Ignored on iOS,
        // where scheduled local notifications are delivered on time anyway.
        delivery: 'alarmClock',
      },
    });
  } catch (error) {
    if (__DEV__) console.warn('[workout] Unable to schedule the rest notification', error);
    return null;
  }
}

export async function cancelRestEnd(notificationId: string | null | undefined) {
  if (!notificationId) return;
  try {
    await cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Already shown or gone.
  }
}
