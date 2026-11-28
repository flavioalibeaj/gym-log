import { MAX_WEEKS, type ScheduleMode } from '@/features/programs/schemas';

/** 0 = Sunday, matching JS Date.getDay() and the database. */
export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Display order: the week starts on Monday. */
export const WEEKDAYS_MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0] as const;

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export const SCHEDULE_MODE_LABELS: Record<ScheduleMode, string> = {
  fixed_weekdays: 'Fixed weekdays',
  sequence: 'Next in sequence',
};

export const SCHEDULE_MODE_HINTS: Record<ScheduleMode, string> = {
  fixed_weekdays: 'Each day has its own weekday.',
  sequence: 'Always do the next day you haven’t done yet.',
};

export const WEEK_CHOICES = [6, 8, 10, 12] as const;

export const EXTEND_CHOICES = [1, 2, 4] as const;

export function weekdayShort(weekday: number | null | undefined) {
  if (weekday === null || weekday === undefined) return null;
  return WEEKDAY_SHORT[weekday] ?? null;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** Local calendar date as YYYY-MM-DD (never UTC, so "today" is the user's today). */
export function toIsoDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseIsoDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(iso: string, days: number) {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Whole calendar days from `from` to `to` (negative if `to` is earlier). DST-safe. */
export function daysBetween(from: string, to: string) {
  const utc = (iso: string) => {
    const [year, month, day] = iso.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** The next Monday after `today` (a week later if today is Monday). */
export function nextMonday(today: string) {
  const weekday = parseIsoDate(today).getDay();
  const offset = ((8 - weekday) % 7) || 7;
  return addDays(today, offset);
}

/** e.g. "Mon, 7 Dec 2026". */
export function formatDate(iso: string) {
  const date = parseIsoDate(iso);
  return `${WEEKDAY_SHORT[date.getDay()]}, ${date.getDate()} ${MONTH_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

export function startDateChoices(today: string) {
  return [
    { label: 'Today', value: today },
    { label: 'Tomorrow', value: addDays(today, 1) },
    { label: 'Next Monday', value: nextMonday(today) },
  ];
}

/** Adds weeks without passing the database limit. */
export function extendWeeks(totalWeeks: number, add: number) {
  return Math.min(totalWeeks + add, MAX_WEEKS);
}

/** "8 weeks", "1 week". */
export function weeksLabel(weeks: number) {
  return weeks === 1 ? '1 week' : `${weeks} weeks`;
}

/** "3 × 8–12". */
export function setsRepsLabel(sets: number, repMin: number, repMax: number) {
  const reps = repMin === repMax ? `${repMin}` : `${repMin}–${repMax}`;
  return `${sets} × ${reps}`;
}

/** "90s", like the spec and the gym whiteboard. */
export function restLabel(seconds: number) {
  return `${seconds}s`;
}

/**
 * Planned sets in a program week: the last progression step that has started,
 * or the exercise's own sets before the first step.
 */
export function setsForWeek(
  slot: { sets: number; setProgression: readonly { from_week: number; sets: number }[] | null },
  week: number
) {
  const step = slot.setProgression?.findLast((s) => s.from_week <= week);
  return step?.sets ?? slot.sets;
}

/** "Weeks 1–3: 3 sets · weeks 4+: 4 sets". */
export function progressionLabel(steps: readonly { from_week: number; sets: number }[]) {
  return steps
    .map((step, i) => {
      const next = steps[i + 1];
      const weeks = next
        ? next.from_week - 1 === step.from_week
          ? `week ${step.from_week}`
          : `weeks ${step.from_week}–${next.from_week - 1}`
        : `weeks ${step.from_week}+`;
      return `${weeks}: ${step.sets} sets`;
    })
    .join(' · ');
}
