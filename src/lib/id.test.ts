import { describe, expect, it } from 'vitest';

import { newId } from '../../lib/id';

describe('newId', () => {
  it('returns unique ids across rapid successive calls', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId()));
    expect(ids.size).toBe(500);
  });

  it('returns a non-empty string', () => {
    expect(typeof newId()).toBe('string');
    expect(newId().length).toBeGreaterThan(0);
  });
});
