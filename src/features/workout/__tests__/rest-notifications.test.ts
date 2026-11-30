import * as Notifications from 'expo-notifications';

import { prepareRestNotifications, scheduleRestEnd } from '@/features/workout/rest-notifications';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  getExactAlarmPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getPermissionsAsync: jest.fn(),
  requestExactAlarmPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  scheduleNotificationAsync: jest.fn(async () => 'notification-1'),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationHandler: jest.fn(),
}));

const permissions = (granted: boolean, canAskAgain: boolean) =>
  ({ granted, canAskAgain }) as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>;

const ENDS_AT = '2026-12-07T17:02:30.000Z';

describe('rest notifications', () => {
  it('notices when notifications are turned on in Settings, without a restart', async () => {
    const getPermissions = jest.mocked(Notifications.getPermissionsAsync);

    // Off: asked once, denied, nothing scheduled.
    getPermissions.mockResolvedValue(permissions(false, true));
    expect(await scheduleRestEnd(ENDS_AT, 'both')).toBeNull();
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    // Turned on in Settings: the next rest is scheduled, and nobody is asked again.
    getPermissions.mockResolvedValue(permissions(true, true));
    expect(await scheduleRestEnd(ENDS_AT, 'both')).toBe('notification-1');
    expect(await prepareRestNotifications()).toBe(true);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: expect.objectContaining({ date: new Date(ENDS_AT), channelId: 'rest-timer-both' }),
      })
    );
  });
});
