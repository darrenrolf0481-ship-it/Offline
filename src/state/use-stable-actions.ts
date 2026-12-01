import { useRef } from 'react';

type AnyFunction = (...args: unknown[]) => unknown;

/**
 * Keeps action identities stable across renders while always calling the latest closure.
 *
 * Every slice publishes its actions through this hook, so a slice's context value only
 * changes when that slice's own state changes. Without it a parent slice re-rendering
 * (or any unrelated state change) would hand consumers a brand-new function identity and
 * defeat the whole point of splitting the store.
 *
 * The latest actions object is captured during render; the ref is only called from event
 * handlers and effects, which always run after that render has committed.
 */
export function useStableActions<T extends Record<string, unknown>>(actions: T): T {
  const latest = useRef(actions);
  latest.current = actions;

  const stable = useRef<T | null>(null);
  if (!stable.current) {
    const wrapped: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(actions)) {
      if (typeof value !== 'function') {
        wrapped[key] = value;
        continue;
      }
      wrapped[key] = (...args: unknown[]) => (latest.current[key] as AnyFunction)(...args);
    }
    stable.current = wrapped as unknown as T;
  }

  return stable.current;
}
