/**
 * Path and action guards applied by the dispatcher before any vendored tool runs.
 *
 * The vendored tools (`vibe-coding-repo/`, which must not be edited in place) build file
 * paths from request parameters with `path.join(workspace, p)`, a `startsWith` prefix
 * check, or no check at all (`rag_get_context` reads whatever path it is given). This
 * module is the hub's own boundary: every path parameter must resolve, after following
 * symlinks, inside the root that tool is meant to use, and glob parameters may not be
 * absolute or climb with `..`.
 */
import fs from 'fs';
import path from 'path';

export interface PathRoots {
  /** WORKSPACE_PATH || cwd — the directory the vendored tools treat as the workspace. */
  workspace: string;
  /** RAG_DOCS_PATH, when RAG is enabled. */
  rag?: string;
}

interface PathRule {
  root: keyof PathRoots;
  /** Single path parameters, resolved against the root. */
  paths?: string[];
  /** Glob parameters (a string or an array of strings) evaluated with the root as cwd. */
  globs?: string[];
  /**
   * The tool reads the parameter as-is (relative to the process cwd, not the root), so it
   * is replaced with the checked absolute path before dispatch.
   */
  absolutize?: boolean;
}

export const TOOL_PATH_RULES: Readonly<Record<string, PathRule>> = {
  filesystem: { root: 'workspace', paths: ['path'], globs: ['pattern', 'ignore'] },
  read_log_file: { root: 'workspace', paths: ['logPath'] },
  analyze_error_logs: { root: 'workspace', paths: ['logPath'] },
  watch_log_changes: { root: 'workspace', paths: ['logPath'] },
  find_log_files: { root: 'workspace', globs: ['pattern'] },
  aggregate_logs: { root: 'workspace', globs: ['logPattern'] },
  get_vscode_problems: { root: 'workspace', paths: ['filePath'] },
  search_logs: { root: 'workspace', paths: ['logDir'], globs: ['filePattern'] },
  rag_get_context: { root: 'rag', paths: ['filePath'], absolutize: true },
  rag_index_documents: { root: 'rag', globs: ['filePatterns'] },
};

/** Actions refused regardless of HUB_ENABLE_EXEC_TOOLS. */
export const DENIED_ACTIONS: Readonly<Record<string, readonly string[]>> = {
  // Returns all of process.env, or any variable by name.
  shell: ['get_environment'],
};

export interface GuardResult {
  ok: boolean;
  value: Record<string, unknown>;
  status?: 400 | 403;
  error?: string;
}

function isInside(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** realpath of `target`, or of its deepest existing ancestor joined with the missing rest. */
function realpathLenient(target: string): string {
  let current = target;
  const missing: string[] = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync(current), ...missing);
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return target;
      missing.unshift(path.basename(current));
      current = parent;
    }
  }
}

/** Absolute path inside `root` (symlinks followed), or null when it escapes. */
export function resolveInside(root: string, input: string): string | null {
  if (input.includes('\0')) return null;
  const realRoot = realpathLenient(path.resolve(root));
  const resolved = path.resolve(realRoot, input);
  if (!isInside(realRoot, resolved)) return null;
  const real = realpathLenient(resolved);
  return isInside(realRoot, real) ? real : null;
}

/** Globs run with the root as cwd; refuse anything that could leave it. */
export function isSafeGlob(pattern: string): boolean {
  if (pattern.includes('\0')) return false;
  if (path.isAbsolute(pattern) || path.win32.isAbsolute(pattern)) return false;
  if (pattern.startsWith('~')) return false;
  // Any `..`, including inside braces like `{..,x}/secret`, could expand to a parent.
  return !pattern.includes('..');
}

export function checkToolAccess(
  toolName: string,
  params: Record<string, unknown>,
  roots: PathRoots
): GuardResult {
  const denied = DENIED_ACTIONS[toolName];
  if (denied && typeof params.action === 'string' && denied.includes(params.action)) {
    return {
      ok: false,
      value: {},
      status: 403,
      error: `'${toolName}' action '${params.action}' is disabled on this hub.`,
    };
  }

  const rule = TOOL_PATH_RULES[toolName];
  if (!rule) return { ok: true, value: params };

  const root = roots[rule.root];
  const fail = (error: string): GuardResult => ({ ok: false, value: {}, status: 403, error });
  const value = { ...params };

  for (const key of rule.paths ?? []) {
    const raw = params[key];
    if (raw === undefined) continue;
    if (typeof raw !== 'string') return fail(`'${key}' must be a string path.`);
    if (!root) return fail(`'${toolName}' is unavailable: its root directory is not configured.`);
    const resolved = resolveInside(root, raw);
    if (!resolved) return fail(`'${key}' must stay inside the ${rule.root} directory.`);
    if (rule.absolutize) value[key] = resolved;
  }

  for (const key of rule.globs ?? []) {
    const raw = params[key];
    if (raw === undefined) continue;
    const patterns = Array.isArray(raw) ? raw : [raw];
    for (const pattern of patterns) {
      if (typeof pattern !== 'string' || !isSafeGlob(pattern)) {
        return fail(`'${key}' must be a relative pattern without '..'.`);
      }
    }
  }

  return { ok: true, value };
}

/**
 * Read the hub's own secrets and remove them from `env`, so tools and child processes
 * (which inherit `process.env`) never see them.
 */
export function takeEnvSecrets<K extends string>(
  names: readonly K[],
  env: NodeJS.ProcessEnv = process.env
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const name of names) {
    const value = env[name];
    if (value) out[name] = value;
    delete env[name];
  }
  return out;
}
