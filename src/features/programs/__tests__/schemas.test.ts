import {
  exerciseSlotFormSchema,
  parseSetProgression,
  scheduleFormSchema,
  setProgressionSchema,
  startProgramFormSchema,
  toSlotFormValues,
  toSlotInput,
} from '@/features/programs/schemas';
import {
  addDays,
  extendWeeks,
  formatDate,
  nextMonday,
  progressionLabel,
  restLabel,
  setsRepsLabel,
} from '@/features/programs/schedule';

function issues(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return result.error?.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) ?? [];
}

describe('setProgressionSchema', () => {
  it('accepts increasing weeks', () => {
    expect(
      setProgressionSchema.safeParse([
        { from_week: 1, sets: 3 },
        { from_week: 4, sets: 4 },
      ]).success
    ).toBe(true);
  });

  it.each([
    ['empty', []],
    ['non-increasing weeks', [{ from_week: 4, sets: 3 }, { from_week: 4, sets: 4 }]],
    ['week 0', [{ from_week: 0, sets: 3 }]],
    ['too many sets', [{ from_week: 1, sets: 21 }]],
    ['fractions', [{ from_week: 1.5, sets: 3 }]],
    ['extra keys', [{ from_week: 1, sets: 3, reps: 8 }]],
  ])('rejects %s (like the database check)', (_label, value) => {
    expect(setProgressionSchema.safeParse(value).success).toBe(false);
  });

  it('reads invalid stored data as no progression', () => {
    expect(parseSetProgression('nonsense')).toBeNull();
    expect(parseSetProgression(null)).toBeNull();
  });
});

describe('exerciseSlotFormSchema', () => {
  const valid = { sets: '3', repMin: '8', repMax: '12', restSeconds: '90', progression: [] };

  it('accepts valid values and converts them to numbers', () => {
    const parsed = exerciseSlotFormSchema.parse({
      ...valid,
      progression: [{ fromWeek: '4', sets: '4' }],
    });
    expect(toSlotInput(parsed)).toEqual({
      sets: 3,
      repMin: 8,
      repMax: 12,
      restSeconds: 90,
      setProgression: [{ from_week: 4, sets: 4 }],
    });
  });

  it('stores no progression as null and round-trips form values', () => {
    const input = toSlotInput(exerciseSlotFormSchema.parse(valid));
    expect(input.setProgression).toBeNull();
    expect(toSlotFormValues(input)).toEqual(valid);
  });

  it('rejects a max below the min', () => {
    expect(issues(exerciseSlotFormSchema.safeParse({ ...valid, repMin: '12', repMax: '8' }))).toEqual([
      'repMax: The maximum must be at least the minimum.',
    ]);
  });

  it('rejects out of range and non-numbers', () => {
    expect(issues(exerciseSlotFormSchema.safeParse({ ...valid, sets: '21' }))).toEqual([
      'sets: The sets must be between 1 and 20.',
    ]);
    expect(issues(exerciseSlotFormSchema.safeParse({ ...valid, restSeconds: '1m' }))).toEqual([
      'restSeconds: Enter the rest time as a whole number.',
    ]);
  });

  it('requires progression steps to start in later weeks', () => {
    const result = exerciseSlotFormSchema.safeParse({
      ...valid,
      progression: [
        { fromWeek: '4', sets: '4' },
        { fromWeek: '3', sets: '5' },
      ],
    });
    expect(issues(result)).toEqual(['progression.1.fromWeek: Each step must start in a later week.']);
  });
});

describe('startProgramFormSchema', () => {
  const valid = {
    name: '',
    scheduleMode: 'fixed_weekdays' as const,
    totalWeeks: '8',
    startDate: '2026-12-07',
    weekdays: [1, 3, 5],
  };

  it('accepts unique weekdays', () => {
    expect(startProgramFormSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects a repeated or missing weekday in fixed mode', () => {
    expect(issues(startProgramFormSchema.safeParse({ ...valid, weekdays: [1, 1, null] }))).toEqual([
      'weekdays.1: Each weekday can only be used once.',
      'weekdays.2: Choose a weekday.',
    ]);
  });

  it('ignores weekdays in sequence mode', () => {
    expect(
      startProgramFormSchema.safeParse({
        ...valid,
        scheduleMode: 'sequence',
        weekdays: [1, 1, null],
      }).success
    ).toBe(true);
  });

  it('limits weeks to 1–104', () => {
    expect(issues(startProgramFormSchema.safeParse({ ...valid, totalWeeks: '105' }))).toEqual([
      'totalWeeks: The number of weeks must be between 1 and 104.',
    ]);
  });
});

describe('scheduleFormSchema', () => {
  it('puts weekday errors on the day', () => {
    const result = scheduleFormSchema.safeParse({
      scheduleMode: 'fixed_weekdays',
      days: [
        { id: 'a', name: 'A', weekday: 2 },
        { id: 'b', name: 'B', weekday: 2 },
      ],
    });
    expect(issues(result)).toEqual(['days.1: Each weekday can only be used once.']);
  });
});

describe('schedule helpers', () => {
  it('finds the next Monday', () => {
    expect(nextMonday('2026-11-28')).toBe('2026-11-30'); // Saturday
    expect(nextMonday('2026-11-29')).toBe('2026-11-30'); // Sunday
    expect(nextMonday('2026-11-30')).toBe('2026-12-07'); // Monday → a week later
  });

  it('adds days across months', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('formats dates', () => {
    expect(formatDate('2026-12-07')).toBe('Mon, 7 Dec 2026');
  });

  it('extends without passing 104 weeks', () => {
    expect(extendWeeks(8, 2)).toBe(10);
    expect(extendWeeks(103, 4)).toBe(104);
  });

  it('labels sets, rest and progression', () => {
    expect(setsRepsLabel(3, 8, 12)).toBe('3 × 8–12');
    expect(setsRepsLabel(5, 5, 5)).toBe('5 × 5');
    expect(restLabel(75)).toBe('75s');
    expect(restLabel(150)).toBe('150s');
    expect(
      progressionLabel([
        { from_week: 1, sets: 3 },
        { from_week: 4, sets: 4 },
        { from_week: 7, sets: 5 },
      ])
    ).toBe('weeks 1–3: 3 sets · weeks 4–6: 4 sets · weeks 7+: 5 sets');
  });
});
