import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  checkToolAccess,
  isSafeGlob,
  resolveInside,
  takeEnvSecrets,
  type PathRoots,
} from '../../lib/tool-paths';

let base: string;
let workspace: string;
let rag: string;
let roots: PathRoots;

beforeAll(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tool-paths-')));
  workspace = path.join(base, 'ws');
  rag = path.join(base, 'docs');
  fs.mkdirSync(path.join(workspace, 'logs'), { recursive: true });
  fs.mkdirSync(rag);
  fs.mkdirSync(path.join(base, 'ws-sibling'));
  fs.writeFileSync(path.join(workspace, 'logs', 'app.log'), 'ok');
  fs.writeFileSync(path.join(base, 'secret.txt'), 'secret');
  fs.writeFileSync(path.join(rag, 'guide.md'), '# guide');
  fs.symlinkSync(base, path.join(workspace, 'escape'));
  roots = { workspace, rag };
});

afterAll(() => {
  fs.rmSync(base, { recursive: true, force: true });
});

describe('resolveInside', () => {
  it('accepts paths inside the root, existing or not', () => {
    expect(resolveInside(workspace, 'logs/app.log')).toBe(path.join(workspace, 'logs', 'app.log'));
    expect(resolveInside(workspace, 'new/dir/file.txt')).toBe(
      path.join(workspace, 'new', 'dir', 'file.txt')
    );
    expect(resolveInside(workspace, '.')).toBe(workspace);
  });

  it('refuses traversal, absolute paths elsewhere, and sibling-prefix paths', () => {
    expect(resolveInside(workspace, '../secret.txt')).toBeNull();
    expect(resolveInside(workspace, 'logs/../../secret.txt')).toBeNull();
    expect(resolveInside(workspace, '/etc/passwd')).toBeNull();
    // `startsWith(workspace)` would accept this; a real containment check must not.
    expect(resolveInside(workspace, '../ws-sibling/x')).toBeNull();
    expect(resolveInside(workspace, path.join(base, 'ws-sibling'))).toBeNull();
  });

  it('refuses symlinks that lead out of the root', () => {
    expect(resolveInside(workspace, 'escape/secret.txt')).toBeNull();
    expect(resolveInside(workspace, 'escape/new-file.txt')).toBeNull();
  });

  it('refuses NUL bytes', () => {
    expect(resolveInside(workspace, 'logs/app.log\0.txt')).toBeNull();
  });
});

describe('isSafeGlob', () => {
  it('allows ordinary relative patterns', () => {
    expect(isSafeGlob('**/*.log')).toBe(true);
    expect(isSafeGlob('logs/*.{log,txt}')).toBe(true);
  });

  it('refuses absolute, parent and home patterns', () => {
    for (const bad of ['/etc/**', 'C:\\Windows\\*', '../**/*.log', '{..,x}/secret*', '~/.ssh/*']) {
      expect(isSafeGlob(bad), bad).toBe(false);
    }
  });
});

describe('checkToolAccess', () => {
  it('refuses shell get_environment but leaves other actions to the exec policy', () => {
    const denied = checkToolAccess('shell', { action: 'get_environment' }, roots);
    expect(denied).toMatchObject({ ok: false, status: 403 });
    expect(checkToolAccess('shell', { action: 'which', command: 'node' }, roots).ok).toBe(true);
  });

  it.each([
    ['read_log_file', { logPath: '../secret.txt' }],
    ['analyze_error_logs', { logPath: 'escape/secret.txt' }],
    ['watch_log_changes', { logPath: '/etc/passwd' }],
    ['filesystem', { action: 'read', path: '../ws-sibling/x' }],
    ['filesystem', { action: 'search', pattern: '../**' }],
    ['find_log_files', { pattern: '/var/log/**' }],
    ['aggregate_logs', { logPattern: '../**/*.log' }],
    ['get_vscode_problems', { filePath: '../secret.txt' }],
    ['rag_get_context', { filePath: '../secret.txt', startLine: 1, endLine: 1 }],
    ['rag_get_context', { filePath: '/etc/passwd', startLine: 1, endLine: 1 }],
    ['rag_index_documents', { filePatterns: ['**/*.md', '../**'] }],
  ])('refuses %s escaping its root', (tool, params) => {
    expect(checkToolAccess(tool, params, roots)).toMatchObject({ ok: false, status: 403 });
  });

  it('passes in-root parameters through unchanged', () => {
    const params = { logPath: 'logs/app.log', lines: 10 };
    expect(checkToolAccess('read_log_file', params, roots)).toEqual({ ok: true, value: params });
    expect(checkToolAccess('filesystem', { action: 'list' }, roots).ok).toBe(true);
    expect(checkToolAccess('fetch_webpage', { url: 'x' }, roots).ok).toBe(true);
  });

  it('gives rag_get_context the checked absolute path, since it reads relative to cwd', () => {
    const result = checkToolAccess(
      'rag_get_context',
      { filePath: 'guide.md', startLine: 1, endLine: 1 },
      roots
    );
    expect(result.ok).toBe(true);
    expect(result.value.filePath).toBe(path.join(rag, 'guide.md'));
  });

  it('refuses rag_get_context when RAG has no root configured', () => {
    const result = checkToolAccess(
      'rag_get_context',
      { filePath: 'guide.md', startLine: 1, endLine: 1 },
      { workspace }
    );
    expect(result).toMatchObject({ ok: false, status: 403 });
  });
});

describe('takeEnvSecrets', () => {
  it('returns the named values and removes them from the environment', () => {
    const env: NodeJS.ProcessEnv = { HUB_TOKEN: 'h', OTHER: 'keep', EMPTY: '' };
    const taken = takeEnvSecrets(['HUB_TOKEN', 'GITHUB_PERSONAL_ACCESS_TOKEN', 'EMPTY'], env);
    expect(taken).toEqual({ HUB_TOKEN: 'h' });
    expect(env).toEqual({ OTHER: 'keep' });
  });
});
