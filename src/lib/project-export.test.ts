import { describe, expect, it } from 'vitest';

import { projectZipEntries, projectZipName } from '../../lib/project-export';
import type { VFile, VFolder } from '../../types';

const folder = (id: string, name: string, projectId = 'p1'): VFolder => ({
  id,
  name,
  projectId,
  updatedAt: 0,
});

const file = (name: string, folderId: string | null, projectId = 'p1'): VFile => ({
  id: name + (folderId ?? ''),
  name,
  content: `// ${name}`,
  language: 'javascript',
  projectId,
  folderId,
  updatedAt: 0,
});

describe('projectZipEntries', () => {
  it('places files under their (possibly nested) folder path', () => {
    const entries = projectZipEntries(
      'p1',
      [file('index.ts', null), file('math.ts', 'f1'), file('notes.md', 'f2')],
      [folder('f1', 'src/utils'), folder('f2', 'New Folder')]
    );
    expect(entries.map((e) => e.path)).toEqual([
      'index.ts',
      'src/utils/math.ts',
      'New Folder/notes.md',
    ]);
    expect(entries[1].content).toBe('// math.ts');
  });

  it('only exports the requested project', () => {
    const entries = projectZipEntries(
      'p1',
      [file('a.ts', null), file('b.ts', null, 'p2')],
      [folder('f9', 'other', 'p2')]
    );
    expect(entries.map((e) => e.path)).toEqual(['a.ts']);
  });

  it('never produces absolute or parent-relative paths', () => {
    const entries = projectZipEntries(
      'p1',
      [file('../../.bashrc', 'f1'), file('/etc/passwd', null), file('C:\\evil.bat', null)],
      [folder('f1', '../../outside')]
    );
    for (const { path } of entries) {
      expect(path.startsWith('/')).toBe(false);
      expect(path.split('/')).not.toContain('..');
      expect(path).not.toMatch(/^[A-Za-z]:/);
    }
    expect(entries.map((e) => e.path)).toEqual(['outside/.bashrc', 'etc_passwd', 'C__evil.bat']);
  });

  it('suffixes colliding paths instead of overwriting', () => {
    const entries = projectZipEntries(
      'p1',
      [file('script.js', null), file('script.js', 'x'), file('Script.js', null)],
      []
    );
    expect(entries.map((e) => e.path)).toEqual(['script.js', 'script (2).js', 'Script (3).js']);
  });
});

describe('projectZipName', () => {
  it('builds a safe archive name', () => {
    expect(projectZipName('My App')).toBe('My App.zip');
    expect(projectZipName('../x/y')).toBe('x_y.zip');
    expect(projectZipName(undefined)).toBe('project.zip');
  });
});
