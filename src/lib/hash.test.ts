import { describe, expect, it } from 'vitest';
import { hashContext } from '../../lib/hash';

describe('hashContext', () => {
  it('hashes ascii deterministically', () => {
    expect(hashContext('termux')).toBe(hashContext('termux'));
    expect(hashContext('termux')).toHaveLength(16);
  });

  it('does not throw on non-latin1 input', () => {
    expect(() => hashContext('sedíment 🛰️ 端末')).not.toThrow();
    expect(hashContext('sedíment 🛰️ 端末')).toHaveLength(16);
  });

  it('separates different prompts', () => {
    expect(hashContext('deploy the agent')).not.toBe(hashContext('deploy the agents'));
  });

  it('honours a custom length', () => {
    expect(hashContext('anything', 8)).toHaveLength(8);
  });
});
