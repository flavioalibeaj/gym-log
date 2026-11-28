import {
  filterExercises,
  groupByMuscleGroup,
  normalizeSearchText,
} from '@/features/exercises/search';
import { testExercises, testMuscleGroups } from '@/features/exercises/test-utils';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const names = (list: { name: string }[]) => list.map((exercise) => exercise.name);

describe('normalizeSearchText', () => {
  it('lowercases, strips accents and turns punctuation into spaces', () => {
    expect(normalizeSearchText('  Pull-Up ')).toBe('pull up');
    expect(normalizeSearchText('45° Back Extension')).toBe('45 back extension');
    expect(normalizeSearchText('Développé')).toBe('developpe');
  });
});

describe('filterExercises', () => {
  const noFilters = { query: '', muscleGroupId: null };

  it('returns everything without filters', () => {
    expect(filterExercises(testExercises, noFilters)).toHaveLength(testExercises.length);
  });

  it('matches every word in any order, ignoring case and punctuation', () => {
    expect(names(filterExercises(testExercises, { ...noFilters, query: 'pull up' }))).toEqual([
      'Pull-up',
    ]);
    expect(names(filterExercises(testExercises, { ...noFilters, query: 'PRESS bench' }))).toEqual([
      'Barbell Bench Press',
    ]);
    expect(filterExercises(testExercises, { ...noFilters, query: 'squat' })).toEqual([]);
  });

  it('filters by muscle group, combined with the query', () => {
    expect(names(filterExercises(testExercises, { query: '', muscleGroupId: 'mg-back' }))).toEqual([
      'Pull-up',
      'Barbell Row',
    ]);
    expect(
      names(filterExercises(testExercises, { query: 'barbell', muscleGroupId: 'mg-back' }))
    ).toEqual(['Barbell Row']);
  });
});

describe('groupByMuscleGroup', () => {
  it('groups in muscle group order, sorts by name and skips empty groups', () => {
    const sections = groupByMuscleGroup(testExercises, [...testMuscleGroups].reverse());
    expect(sections.map((section) => section.title)).toEqual(['Chest', 'Back']);
    expect(names(sections[0].data)).toEqual([
      'Barbell Bench Press',
      'Cable Chest Fly',
      'My Machine Press',
    ]);

    const backOnly = groupByMuscleGroup(testExercises.slice(2, 4), testMuscleGroups);
    expect(backOnly.map((section) => section.title)).toEqual(['Back']);
  });
});
