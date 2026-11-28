import { router } from 'expo-router';

import { daysBetween, formatDate, toIsoDate } from '@/features/programs/schedule';

/** "48 min", "1 h 05 min". */
export function durationLabel(startedAt: string, endedAt: string | null) {
  if (!endedAt) return null;
  const minutes = Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/** "Today", "Yesterday" or "Mon, 7 Dec 2026", in the user's local time. */
export function sessionDateLabel(startedAt: string, today: string) {
  const date = toIsoDate(new Date(startedAt));
  const ago = daysBetween(date, today);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  return formatDate(date);
}

/** "1 set", "12 sets". */
export function setsLabel(count: number) {
  return count === 1 ? '1 set' : `${count} sets`;
}

/** Opens the active workout screen for a program day. */
export function startWorkout(dayId: string, week: number) {
  router.push({ pathname: '/workout/[id]', params: { id: 'new', dayId, week: String(week) } });
}

export function resumeWorkout(id: string) {
  router.push({ pathname: '/workout/[id]', params: { id } });
}
