import { describe, expect, it } from 'vitest';
import { computePhi, PHI_BIAS, PHI_DELTA } from '../../lib/phi';

describe('computePhi', () => {
  it('returns the bias band for an empty hub', () => {
    const reading = computePhi([], 0);
    expect(reading.value).toBe(0);
    expect(reading.upper).toBe(PHI_DELTA);
    expect(reading.lower).toBe(0);
  });

  it('weights nodes by content length in kilobytes', () => {
    const reading = computePhi([{ content: 'a'.repeat(2000) }], 0);
    expect(reading.value).toBeCloseTo(2 + PHI_BIAS, 10);
    expect(reading.upper - reading.value).toBeCloseTo(PHI_DELTA, 10);
  });

  it('counts every installed model as half a node plus one node of bias', () => {
    const reading = computePhi([], 3);
    expect(reading.value).toBeCloseTo(3 * 0.5 + 3 * PHI_BIAS, 10);
  });

  it('never reports a negative lower bound', () => {
    expect(computePhi([], 0).lower).toBeGreaterThanOrEqual(0);
  });
});
