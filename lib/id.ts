/**
 * Collision-resistant ids for persisted entities.
 *
 * `Date.now().toString()` alone repeats whenever two entities are created in the
 * same millisecond (rapid note creation, zip import batches), which corrupts
 * selection and keyed lists. `crypto.randomUUID` is available in every supported
 * browser and in Node 19+; the fallback keeps older/jsdom environments working.
 */
export function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
