/**
 * Sentinel Index (Φ) = Σ(W_i · X_i) + n·B ± Δ
 *
 * W_i is the weight of a node (length of its content in kilobytes), X_i is 1 for
 * an active node, n is the node count, B the system bias and Δ the tolerance.
 */

export const PHI_BIAS = 1.25;
export const PHI_DELTA = 11.3;

export interface PhiReading {
  value: number;
  upper: number;
  lower: number;
}

export function computePhi(nodes: { content: string }[], modelCount = 0): PhiReading {
  const nodeCount = nodes.length + modelCount;
  const weighted =
    nodes.reduce((total, node) => total + (node.content?.length ?? 0) / 1000, 0) + modelCount * 0.5;

  const value = weighted + nodeCount * PHI_BIAS;
  return {
    value,
    upper: value + PHI_DELTA,
    lower: Math.max(0, value - PHI_DELTA),
  };
}
