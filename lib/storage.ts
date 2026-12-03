import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * Persistence layer for the hub.
 *
 * Large collections (files, notes, sessions, agent runs...) live in IndexedDB so
 * we are not limited by the ~5MB localStorage quota. Small preferences stay in
 * localStorage. Every read and write is guarded: a quota failure, a private-mode
 * browser or a corrupt payload degrades to the in-memory value instead of
 * throwing into the React tree.
 */

const DB_NAME = 'offline-hub';
const DB_VERSION = 1;
const STORE = 'kv';
const WRITE_DELAY_MS = 250;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingValues = new Map<string, unknown>();
const warnedKeys = new Set<string>();

function warnOnce(key: string, message: string) {
  if (warnedKeys.has(key)) return;
  warnedKeys.add(key);
  console.warn(`[hub storage] ${key}: ${message}`);
}

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch (error) {
      warnOnce(DB_NAME, `IndexedDB unavailable (${(error as Error).message})`);
      resolve(null);
    }
  });

  return dbPromise;
}

function settle<T>(request: IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(undefined);
  });
}

async function idbGet<T>(db: IDBDatabase | null, key: string): Promise<T | undefined> {
  if (!db) return undefined;
  try {
    const tx = db.transaction(STORE, 'readonly');
    return await settle<T>(tx.objectStore(STORE).get(key));
  } catch {
    return undefined;
  }
}

async function idbSet(db: IDBDatabase | null, key: string, value: unknown): Promise<boolean> {
  if (!db) return false;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const request = tx.objectStore(STORE).put(value, key);
    return await new Promise<boolean>((resolve) => {
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
    });
  } catch (error) {
    warnOnce(key, `IndexedDB write failed (${(error as Error).name || 'error'})`);
    return false;
  }
}

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeLocal(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    warnOnce(key, `localStorage write failed (${(error as Error).name || 'error'})`);
    return false;
  }
}

function removeLocal(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/**
 * Read a collection. A localStorage copy of an IndexedDB-backed key wins over the
 * IndexedDB value, because one only exists when it is the newest data: written when
 * IndexedDB could not confirm a write, by the unload flush (whose IndexedDB write may
 * be cut off by teardown), or by releases that predate IndexedDB. It is moved into
 * IndexedDB and dropped once IndexedDB has it.
 */
export async function loadPersisted<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb();

  let local: T | undefined;
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) local = JSON.parse(raw) as T;
  } catch {
    // Corrupt payload: drop it rather than blocking startup.
    removeLocal(key);
  }

  if (local !== undefined) {
    // Only drop the local copy once IndexedDB has it: a browser without usable
    // IndexedDB would otherwise lose the only copy on the next reload.
    if (await idbSet(db, key, local)) removeLocal(key);
    return local;
  }

  const stored = await idbGet<T>(db, key);
  return stored !== undefined ? stored : fallback;
}

/** Debounced, non-throwing write: IndexedDB first, localStorage as a last resort. */
export function persist(key: string, value: unknown): void {
  const existing = pendingTimers.get(key);
  if (existing) clearTimeout(existing);

  pendingValues.set(key, value);
  pendingTimers.set(
    key,
    setTimeout(() => {
      pendingTimers.delete(key);
      pendingValues.delete(key);
      writeNow(key, value);
    }, WRITE_DELAY_MS)
  );
}

function writeNow(key: string, value: unknown): void {
  void (async () => {
    const db = await openDb();
    if (await idbSet(db, key, value)) {
      // IndexedDB has it; drop any localStorage copy so they cannot diverge.
      removeLocal(key);
      return;
    }
    writeLocal(key, value);
  })();
}

/**
 * Write every debounced value immediately. Called on pagehide/beforeunload so the
 * last ~250ms of edits are not lost when the tab closes or reloads. IndexedDB
 * writes may still be cut off during teardown, so localStorage is used as a
 * synchronous fallback for anything IndexedDB cannot confirm.
 */
export function flushPersisted(): void {
  for (const [key, timer] of pendingTimers) {
    clearTimeout(timer);
    const value = pendingValues.get(key);
    pendingTimers.delete(key);
    pendingValues.delete(key);
    if (value === undefined) continue;
    writeLocal(key, value);
    writeNow(key, value);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPersisted);
  window.addEventListener('beforeunload', flushPersisted);
}

/**
 * State that survives reloads. Hydration is asynchronous, so the returned value
 * starts as `initial` and is replaced once storage answers; writes are ignored
 * until then so a slow read can never clobber saved data with defaults.
 */
export function usePersistedState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadPersisted<T>(key, initial).then((loaded) => {
      if (!alive) return;
      setValue(loaded);
      setHydrated(true);
    });
    return () => {
      alive = false;
    };
    // `initial` is only a fallback for the first read of `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!hydrated) return;
    persist(key, value);
  }, [hydrated, key, value]);

  return [value, setValue];
}
