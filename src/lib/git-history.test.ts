import { describe, expect, it } from 'vitest';

import { addCommit, shortCommitId } from '../../lib/git-history';
import type { GitCommit } from '../../types';

const commit = (n: number): GitCommit => ({
  id: `c${n}`,
  message: `commit ${n}`,
  timestamp: n,
  author: 'test',
  files: [{ id: 'f', content: `content ${n}` }],
});

describe('addCommit', () => {
  it('puts the new commit first', () => {
    const history = addCommit([commit(1)], commit(2));
    expect(history.map((c) => c.id)).toEqual(['c2', 'c1']);
  });

  it('keeps file contents only for the most recent commits', () => {
    let history: GitCommit[] = [];
    for (let n = 1; n <= 5; n++) history = addCommit(history, commit(n), { maxSnapshots: 2 });

    expect(history.map((c) => c.files.length)).toEqual([1, 1, 0, 0, 0]);
    // Older commits keep their message and metadata.
    expect(history[4]).toMatchObject({ id: 'c1', message: 'commit 1', timestamp: 1 });
  });

  it('caps the number of commits', () => {
    let history: GitCommit[] = [];
    for (let n = 1; n <= 10; n++) history = addCommit(history, commit(n), { maxCommits: 3 });
    expect(history.map((c) => c.id)).toEqual(['c10', 'c9', 'c8']);
  });

  it('trims oversized history persisted before the cap existed', () => {
    const legacy = Array.from({ length: 30 }, (_, i) => commit(30 - i));
    const history = addCommit(legacy, commit(31), { maxSnapshots: 20 });
    expect(history.filter((c) => c.files.length > 0)).toHaveLength(20);
  });

  it('does not mutate the previous history', () => {
    const previous = [commit(1)];
    addCommit(previous, commit(2), { maxSnapshots: 1 });
    expect(previous[0].files).toHaveLength(1);
  });
});

describe('shortCommitId', () => {
  it('shortens UUIDs and keeps legacy short ids readable', () => {
    expect(shortCommitId('3f2a9c1e-77b0-4d2e-9a10-5c3b2e1f0a99')).toBe('3f2a9c1');
    expect(shortCommitId('k3j9x2a1q')).toBe('k3j9x2a');
  });
});
