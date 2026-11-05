// The content for every screen (task 2.2): opens the phone's database, downloads what changed when the app starts and
// when it comes back to the front (at most every 15 minutes), and tells screens to re-read after an update.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import type { ContentDb } from './db';
import { getMeta, openContentDb } from './db';
import type { SyncProgress, SyncResult } from './sync';
import { syncContent } from './sync';

const RECHECK_MS = 15 * 60 * 1000;

export interface ContentState {
  readonly db: ContentDb | null;
  /** The content version on the phone (null before the first download). */
  readonly version: number | null;
  readonly checkedAt: string | null;
  readonly syncing: boolean;
  readonly progress: SyncProgress | null;
  readonly last: SyncResult | null;
  /** Changes after every update, so screens read the database again. */
  readonly revision: number;
  readonly syncNow: () => Promise<void>;
  /** Re-reads the database (after a file is downloaded on request). */
  readonly refresh: () => void;
}

const Context = createContext<ContentState | null>(null);

export function ContentProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<ContentDb | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [last, setLast] = useState<SyncResult | null>(null);
  const [revision, setRevision] = useState(0);
  const running = useRef(false);
  const lastRun = useRef(0);

  const readMeta = useCallback(async (database: ContentDb) => {
    const v = await getMeta(database, 'version');
    setVersion(v === null ? null : Number(v));
    setCheckedAt(await getMeta(database, 'checked_at'));
  }, []);

  const run = useCallback(
    async (database: ContentDb) => {
      if (running.current) return;
      running.current = true;
      lastRun.current = Date.now();
      setSyncing(true);
      setProgress(null);
      try {
        const result = await syncContent(database, setProgress);
        setLast(result);
        await readMeta(database);
        if (result.state === 'updated') setRevision((r) => r + 1);
      } finally {
        running.current = false;
        setSyncing(false);
        setProgress(null);
      }
    },
    [readMeta],
  );

  useEffect(() => {
    let alive = true;
    void openContentDb().then(async (database) => {
      if (!alive) return;
      setDb(database);
      await readMeta(database);
      setRevision((r) => r + 1);
      await run(database);
    });
    return () => {
      alive = false;
    };
  }, [readMeta, run]);

  useEffect(() => {
    if (!db) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastRun.current > RECHECK_MS) void run(db);
    });
    return () => sub.remove();
  }, [db, run]);

  const syncNow = useCallback(async () => {
    if (db) await run(db);
  }, [db, run]);

  const refresh = useCallback(() => setRevision((r) => r + 1), []);

  const value = useMemo(
    () => ({ db, version, checkedAt, syncing, progress, last, revision, syncNow, refresh }),
    [db, version, checkedAt, syncing, progress, last, revision, syncNow, refresh],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useContent(): ContentState {
  const value = useContext(Context);
  if (!value) throw new Error('useContent needs ContentProvider');
  return value;
}

/** Reads from the phone's database, again after every content update. */
export function useQuery<T>(read: (db: ContentDb) => Promise<T>, deps: readonly unknown[]): T | undefined {
  const { db, revision } = useContent();
  const [value, setValue] = useState<T>();
  useEffect(() => {
    if (!db) return;
    let alive = true;
    void read(db).then((v) => {
      if (alive) setValue(v);
    });
    return () => {
      alive = false;
    };
    // The caller lists what the query depends on (deps); the read function itself is left out on purpose.
  }, [db, revision, ...deps]);
  return value;
}
