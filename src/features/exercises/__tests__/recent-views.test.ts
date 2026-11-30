import {
  MAX_RECENT_VIEWS,
  mergeRecentExerciseIds,
  recentViewsStore,
} from '@/features/exercises/recent-views';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

function createStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

const at = (minute: number) => new Date(Date.UTC(2026, 10, 28, 10, minute));

describe('recentViewsStore', () => {
  it('puts the latest view first and removes duplicates', () => {
    const storage = createStorage();
    recentViewsStore.record('user-1', 'a', at(1), storage);
    recentViewsStore.record('user-1', 'b', at(2), storage);
    recentViewsStore.record('user-1', 'a', at(3), storage);

    expect(recentViewsStore.read('user-1', storage)).toEqual([
      { exerciseId: 'a', viewedAt: at(3).toISOString() },
      { exerciseId: 'b', viewedAt: at(2).toISOString() },
    ]);
  });

  it(`keeps only the newest ${MAX_RECENT_VIEWS}`, () => {
    const storage = createStorage();
    for (let i = 0; i < MAX_RECENT_VIEWS + 3; i += 1) {
      recentViewsStore.record('user-1', `ex-${i}`, at(i), storage);
    }

    const views = recentViewsStore.read('user-1', storage);
    expect(views).toHaveLength(MAX_RECENT_VIEWS);
    expect(views[0].exerciseId).toBe(`ex-${MAX_RECENT_VIEWS + 2}`);
  });

  it('keeps users apart', () => {
    const storage = createStorage();
    recentViewsStore.record('user-1', 'a', at(1), storage);

    expect(recentViewsStore.read('user-2', storage)).toEqual([]);
  });

  it('clears one user without touching another', () => {
    const storage = createStorage();
    recentViewsStore.record('user-1', 'a', at(1), storage);
    recentViewsStore.record('user-2', 'b', at(2), storage);

    recentViewsStore.clear('user-1', storage);

    expect(recentViewsStore.read('user-1', storage)).toEqual([]);
    expect(recentViewsStore.read('user-2', storage)).toHaveLength(1);
  });

  it('ignores missing or corrupt data', () => {
    const storage = createStorage();
    expect(recentViewsStore.read('user-1', storage)).toEqual([]);

    storage.values.set('gymlog:recent-exercises:user-1', '{not json');
    expect(recentViewsStore.read('user-1', storage)).toEqual([]);

    storage.values.set('gymlog:recent-exercises:user-1', JSON.stringify([{ nope: true }]));
    expect(recentViewsStore.read('user-1', storage)).toEqual([]);
  });
});

describe('mergeRecentExerciseIds', () => {
  const available = new Set(['a', 'b', 'c', 'd']);

  it('merges logged and viewed exercises, newest first, once each', () => {
    const ids = mergeRecentExerciseIds(
      [
        { exerciseId: 'a', lastUsedAt: at(10).toISOString() },
        { exerciseId: 'b', lastUsedAt: at(5).toISOString() },
      ],
      [
        { exerciseId: 'c', viewedAt: at(7).toISOString() },
        { exerciseId: 'b', viewedAt: at(20).toISOString() },
      ],
      available
    );

    expect(ids).toEqual(['b', 'a', 'c']);
  });

  it('drops unavailable (archived or deleted) exercises and respects the limit', () => {
    const ids = mergeRecentExerciseIds(
      [{ exerciseId: 'gone', lastUsedAt: at(30).toISOString() }],
      [
        { exerciseId: 'a', viewedAt: at(3).toISOString() },
        { exerciseId: 'b', viewedAt: at(2).toISOString() },
        { exerciseId: 'c', viewedAt: at(1).toISOString() },
      ],
      available,
      2
    );

    expect(ids).toEqual(['a', 'b']);
  });
});
