import type { SQLiteDatabase } from 'expo-sqlite';

import { parseLocalWorkout, type LocalWorkout } from '@/features/workout/schemas';

/**
 * Workouts on the device (SPEC 3.10). One row per workout, holding the whole
 * workout as JSON: it's written on every change, and a workout is small.
 *
 * sync_state:
 * - local:   in progress, never uploaded
 * - pending: completed, waiting to be uploaded (the sync queue)
 * - synced:  uploaded; removed the next time the app starts
 */
export type SyncState = 'local' | 'pending' | 'synced';

export type StoredWorkout = {
  workout: LocalWorkout;
  syncState: SyncState;
  /** The last upload error the server returned (not network errors). */
  syncError: string | null;
};

export interface LocalWorkoutDb {
  /** The user's workouts, oldest first. Unreadable rows are skipped. */
  loadAll(userId: string): StoredWorkout[];
  save(entry: StoredWorkout): void;
  remove(id: string): void;
  /** Removes every synced workout of the user. */
  pruneSynced(userId: string): void;
  /** Removes every workout of the user, synced or not (account deleted). */
  removeAllForUser(userId: string): void;
}

const SCHEMA_VERSION = 1;

type Row = { data: string; sync_state: string; sync_error: string | null };

function toSyncState(value: string): SyncState {
  return value === 'pending' || value === 'synced' ? value : 'local';
}

/** The real database. Opened on first use, so importing this file has no side effects. */
export function createSqliteWorkoutDb(name = 'gymlog.db'): LocalWorkoutDb {
  let db: SQLiteDatabase | null = null;

  function open() {
    if (db) return db;
    // Loaded lazily: the native module isn't available in tests.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SQLite = require('expo-sqlite') as typeof import('expo-sqlite');
    const opened = SQLite.openDatabaseSync(name);
    migrate(opened);
    db = opened;
    return opened;
  }

  return {
    loadAll(userId) {
      const rows = open().getAllSync<Row>(
        'select data, sync_state, sync_error from local_workouts where user_id = ? order by started_at',
        userId
      );
      return rows.flatMap((row) => {
        const workout = parseLocalWorkout(row.data);
        if (!workout || workout.userId !== userId) return [];
        return [{ workout, syncState: toSyncState(row.sync_state), syncError: row.sync_error }];
      });
    },

    save({ workout, syncState, syncError }) {
      open().runSync(
        `insert into local_workouts (id, user_id, status, sync_state, sync_error, started_at, data, updated_at)
         values (?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (id) do update set
           status = excluded.status,
           sync_state = excluded.sync_state,
           sync_error = excluded.sync_error,
           data = excluded.data,
           updated_at = excluded.updated_at`,
        workout.id,
        workout.userId,
        workout.status,
        syncState,
        syncError,
        workout.startedAt,
        JSON.stringify(workout),
        new Date().toISOString()
      );
    },

    remove(id) {
      open().runSync('delete from local_workouts where id = ?', id);
    },

    pruneSynced(userId) {
      open().runSync(
        "delete from local_workouts where user_id = ? and sync_state = 'synced'",
        userId
      );
    },

    removeAllForUser(userId) {
      open().runSync('delete from local_workouts where user_id = ?', userId);
    },
  };
}

function migrate(db: SQLiteDatabase) {
  const current = db.getFirstSync<{ user_version: number }>('pragma user_version')?.user_version ?? 0;
  if (current >= SCHEMA_VERSION) return;

  db.withTransactionSync(() => {
    if (current < 1) {
      db.execSync(`
        create table if not exists local_workouts (
          id text primary key not null,
          user_id text not null,
          status text not null,
          sync_state text not null,
          sync_error text,
          started_at text not null,
          data text not null,
          updated_at text not null
        );
        create index if not exists local_workouts_user_idx on local_workouts (user_id, started_at);
      `);
    }
    db.execSync(`pragma user_version = ${SCHEMA_VERSION}`);
  });
  // WAL keeps writes fast and safe when the app is killed mid-write.
  db.execSync('pragma journal_mode = wal');
}

/** An in-memory database with the same behaviour, for tests. */
export function createMemoryWorkoutDb(): LocalWorkoutDb & { rows: Map<string, string> } {
  // Stored as JSON, like SQLite, so tests catch anything that doesn't survive a round trip.
  const rows = new Map<string, string>();

  return {
    rows,
    loadAll(userId) {
      return [...rows.values()]
        .map((json) => JSON.parse(json) as { entry: StoredWorkout })
        .flatMap(({ entry }) => {
          const workout = parseLocalWorkout(JSON.stringify(entry.workout));
          return workout && workout.userId === userId ? [{ ...entry, workout }] : [];
        })
        .sort((a, b) => a.workout.startedAt.localeCompare(b.workout.startedAt));
    },
    save(entry) {
      rows.set(entry.workout.id, JSON.stringify({ entry }));
    },
    remove(id) {
      rows.delete(id);
    },
    pruneSynced(userId) {
      for (const [id, json] of rows) {
        const { entry } = JSON.parse(json) as { entry: StoredWorkout };
        if (entry.workout.userId === userId && entry.syncState === 'synced') rows.delete(id);
      }
    },
    removeAllForUser(userId) {
      for (const [id, json] of rows) {
        const { entry } = JSON.parse(json) as { entry: StoredWorkout };
        if (entry.workout.userId === userId) rows.delete(id);
      }
    },
  };
}
