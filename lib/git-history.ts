/**
 * Bounds for the in-browser git model.
 *
 * Each commit snapshots the full content of every staged file into the `hub_git`
 * IndexedDB value, which is rewritten as a whole on every change, so history grew
 * without limit. Nothing reads old snapshots back (there is no restore or diff yet),
 * so only the most recent commits keep file contents; older ones keep their message
 * and metadata, and the list itself is capped.
 */
import type { GitCommit } from '../types';

export const MAX_COMMITS = 200;
export const MAX_SNAPSHOTS = 20;

export function addCommit(
  commits: GitCommit[],
  commit: GitCommit,
  limits: { maxCommits?: number; maxSnapshots?: number } = {}
): GitCommit[] {
  const maxCommits = limits.maxCommits ?? MAX_COMMITS;
  const maxSnapshots = limits.maxSnapshots ?? MAX_SNAPSHOTS;

  return [commit, ...commits]
    .slice(0, maxCommits)
    .map((c, index) => (index < maxSnapshots || c.files.length === 0 ? c : { ...c, files: [] }));
}

/** The short form shown in the history list. */
export function shortCommitId(id: string): string {
  return id.replace(/-/g, '').slice(0, 7);
}
