/**
 * Turn a workspace project into zip entries.
 *
 * Folders are flat: a zip-imported folder's name is its full path (`src/utils`), a
 * user-created one is a single name. Every segment is cleaned so an archive can never
 * contain an absolute path or `..` (zip-slip when someone extracts it), and colliding
 * paths get a numbered suffix instead of overwriting each other.
 */
import type { VFile, VFolder } from '../types';

export interface ZipEntry {
  path: string;
  content: string;
}

function cleanSegments(raw: string): string[] {
  return raw
    .split(/[/\\]+/)
    .map((segment) => segment.replace(/[\u0000-\u001f:*?"<>|]/g, '_').trim())
    .filter((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

function withSuffix(path: string, n: number): string {
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  const extAt = dot > slash + 1 ? dot : path.length;
  return `${path.slice(0, extAt)} (${n})${path.slice(extAt)}`;
}

export function projectZipEntries(
  projectId: string,
  files: VFile[],
  folders: VFolder[]
): ZipEntry[] {
  const folderPath = new Map(
    folders.filter((f) => f.projectId === projectId).map((f) => [f.id, cleanSegments(f.name)])
  );

  const used = new Set<string>();
  const entries: ZipEntry[] = [];
  for (const file of files) {
    if (file.projectId !== projectId) continue;
    const dir = (file.folderId && folderPath.get(file.folderId)) || [];
    const name = cleanSegments(file.name).join('_') || 'untitled';
    const base = [...dir, name].join('/');

    let path = base;
    for (let n = 2; used.has(path.toLowerCase()); n++) path = withSuffix(base, n);
    used.add(path.toLowerCase());
    entries.push({ path, content: file.content });
  }
  return entries;
}

/** A download-safe archive name for the project. */
export function projectZipName(projectName: string | undefined): string {
  const base = cleanSegments(projectName || '').join('_') || 'project';
  return `${base}.zip`;
}
