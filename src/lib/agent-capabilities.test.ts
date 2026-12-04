import { describe, expect, it } from 'vitest';

import {
  describeHubResult,
  LABEL_TOOLS,
  missingArgument,
  readSharedNote,
  searchSharedNotes,
  toolsForLabels,
} from '../../lib/agent-capabilities';
import type { Note } from '../../types';

const ALL = toolsForLabels(Object.keys(LABEL_TOOLS));

describe('toolsForLabels', () => {
  it('grants only the tools a label maps to, and nothing for unknown labels', () => {
    expect(toolsForLabels(['Knowledge Base']).map((t) => t.name)).toEqual([
      'search_notes',
      'read_note',
    ]);
    expect(toolsForLabels(['Root Access', 'shell'])).toEqual([]);
  });

  it('exposes the definitions the model sees under the same names', () => {
    for (const spec of ALL) expect(spec.definition.function.name).toBe(spec.name);
  });
});

describe('step 1 is read-only', () => {
  it('maps only read and compute tools', () => {
    for (const spec of ALL) expect(['read', 'compute']).toContain(spec.class);
  });

  it('never reaches a hub tool or action that writes or executes', () => {
    const allowedHubTools = new Set([
      'filesystem',
      'find_log_files',
      'read_log_file',
      'rag_search',
    ]);
    const hostile = {
      action: 'write',
      path: 'x',
      content: 'pwned',
      pattern: '*',
      logPath: 'a.log',
      query: 'q',
      lines: 10,
    };
    for (const spec of ALL) {
      if (spec.target.kind !== 'hub') continue;
      expect(allowedHubTools.has(spec.target.tool), spec.target.tool).toBe(true);
      const params = spec.target.params(hostile);
      // The model's own `action` is never passed through: the spec fixes it.
      if (spec.target.tool === 'filesystem') {
        expect(['read', 'list', 'search']).toContain(params.action);
      }
      expect(params).not.toHaveProperty('content');
    }
  });

  it('clamps read_log_file line counts', () => {
    const spec = ALL.find((t) => t.name === 'read_log_file')!;
    if (spec.target.kind !== 'hub') throw new Error('expected hub target');
    expect(spec.target.params({ logPath: 'a.log', lines: 1e9 })).toEqual({
      logPath: 'a.log',
      lines: 500,
    });
  });
});

describe('missingArgument', () => {
  it('requires non-empty strings for required arguments', () => {
    const spec = ALL.find((t) => t.name === 'read_file')!;
    expect(missingArgument(spec, { path: 'a' })).toBeNull();
    expect(missingArgument(spec, { path: ' ' })).toBe('path');
    expect(missingArgument(spec, { path: 3 })).toBe('path');
  });
});

describe('shared notes', () => {
  const notes: Note[] = [
    {
      id: 'n1',
      title: 'Deploy steps',
      content: 'Run the build then deploy',
      updatedAt: 0,
      agentVisible: true,
    },
    { id: 'n2', title: 'Passwords', content: 'deploy key: hunter2', updatedAt: 0 },
  ];

  it('searches only notes shared with agents', () => {
    const out = searchSharedNotes(notes, 'deploy');
    expect(out).toContain('n1');
    expect(out).not.toContain('n2');
    expect(out).not.toContain('hunter2');
  });

  it('treats the query as plain text, not a pattern', () => {
    expect(searchSharedNotes(notes, '.*')).toContain('No shared notes match');
  });

  it('says when nothing is shared', () => {
    expect(searchSharedNotes([notes[1]], 'deploy')).toBe('No notes are shared with agents.');
  });

  it('reads a shared note and hides unshared ones', () => {
    expect(readSharedNote(notes, 'n1')).toContain('Run the build');
    expect(readSharedNote(notes, 'n2')).toBeNull();
    expect(readSharedNote(notes, 'nope')).toBeNull();
  });
});

describe('describeHubResult', () => {
  it('unwraps MCP text content on success', () => {
    const body = {
      status: 'success',
      data: { content: [{ type: 'text', text: '{"entries":[]}' }] },
    };
    expect(describeHubResult(true, body)).toEqual({ ok: true, output: '{"entries":[]}' });
  });

  it('carries the hub message on failure', () => {
    expect(describeHubResult(false, { status: 'error', data: 'ENOENT' })).toEqual({
      ok: false,
      output: 'ENOENT',
    });
    expect(describeHubResult(false, null)).toEqual({
      ok: false,
      output: 'the hub refused the call',
    });
  });
});
