// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Storage = typeof import('../../lib/storage');

/**
 * Minimal IndexedDB stand-in. `commitWrites = false` simulates a tab being torn down
 * before a pending put commits: the request never settles and nothing is stored.
 */
function stubIndexedDb(initial: Record<string, unknown> = {}) {
  const store = new Map<string, unknown>(Object.entries(initial));
  const state = { commitWrites: true, store };

  const request = <T>(result?: T) => {
    const req: { result?: T; onsuccess?: () => void; onerror?: () => void } = { result };
    queueMicrotask(() => req.onsuccess?.());
    return req;
  };

  const db = {
    objectStoreNames: { contains: () => true },
    transaction: () => ({
      objectStore: () => ({
        get: (key: string) => request(store.get(key)),
        put: (value: unknown, key: string) => {
          const req: { onsuccess?: () => void; onerror?: () => void } = {};
          if (state.commitWrites) {
            queueMicrotask(() => {
              store.set(key, value);
              req.onsuccess?.();
            });
          }
          return req;
        },
      }),
    }),
  };

  vi.stubGlobal('indexedDB', { open: () => request(db) });
  return state;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

async function freshStorage(): Promise<Storage> {
  vi.resetModules();
  return import('../../lib/storage');
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadPersisted', () => {
  it('returns the IndexedDB value when there is no local copy', async () => {
    stubIndexedDb({ hub_notes: ['saved'] });
    const storage = await freshStorage();
    expect(await storage.loadPersisted('hub_notes', [])).toEqual(['saved']);
  });

  it('prefers a newer local copy, moves it into IndexedDB, then drops it', async () => {
    const idb = stubIndexedDb({ hub_notes: ['stale'] });
    localStorage.setItem('hub_notes', JSON.stringify(['newest']));
    const storage = await freshStorage();

    expect(await storage.loadPersisted('hub_notes', [])).toEqual(['newest']);
    expect(idb.store.get('hub_notes')).toEqual(['newest']);
    expect(localStorage.getItem('hub_notes')).toBeNull();
  });

  it('keeps the local copy when IndexedDB cannot take it', async () => {
    const idb = stubIndexedDb({ hub_notes: ['stale'] });
    idb.commitWrites = false;
    localStorage.setItem('hub_notes', JSON.stringify(['newest']));
    const storage = await freshStorage();

    const loaded = storage.loadPersisted('hub_notes', []);
    // The put never settles in this stub, so only check the local copy survives meanwhile.
    await settle();
    expect(localStorage.getItem('hub_notes')).toBe(JSON.stringify(['newest']));
    void loaded;
  });

  it('drops a corrupt local copy and falls back to IndexedDB', async () => {
    stubIndexedDb({ hub_notes: ['saved'] });
    localStorage.setItem('hub_notes', '{not json');
    const storage = await freshStorage();

    expect(await storage.loadPersisted('hub_notes', [])).toEqual(['saved']);
    expect(localStorage.getItem('hub_notes')).toBeNull();
  });
});

describe('flush on unload', () => {
  it('a reload after the tab closes mid-write returns the newest edit', async () => {
    const idb = stubIndexedDb({ hub_notes: ['old'] });
    const storage = await freshStorage();

    storage.persist('hub_notes', ['newest']); // still inside the debounce window
    idb.commitWrites = false; // the tab is closing: IndexedDB writes never commit
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(idb.store.get('hub_notes')).toEqual(['old']);

    // "Reload": a fresh module instance, IndexedDB working again.
    idb.commitWrites = true;
    const reloaded = await freshStorage();
    expect(await reloaded.loadPersisted('hub_notes', [])).toEqual(['newest']);
  });

  it('removes the local copy once IndexedDB confirms the flushed write', async () => {
    const idb = stubIndexedDb({ hub_notes: ['old'] });
    const storage = await freshStorage();

    storage.persist('hub_notes', ['newest']);
    storage.flushPersisted();
    await settle();

    expect(idb.store.get('hub_notes')).toEqual(['newest']);
    expect(localStorage.getItem('hub_notes')).toBeNull();
  });
});
