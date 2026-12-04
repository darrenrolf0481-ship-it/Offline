/**
 * What an agent may call, decided in code from its declared tool labels.
 *
 * The model is shown only the tools its labels map to, and the run loop refuses any
 * other name. Step 1 (see docs/design/agent-runs.md) maps read and compute tools only:
 * nothing here writes, executes on the machine, or sends data off it.
 */
import type { Note } from '../types';

export type ToolClass = 'read' | 'compute';

/** Ollama's native tool definition. */
export interface ModelTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, { type: string; description: string }>;
      required: string[];
    };
  };
}

interface HubTarget {
  kind: 'hub';
  tool: string;
  params: (args: Record<string, unknown>) => Record<string, unknown>;
}

interface LocalTarget {
  kind: 'local';
  local: 'search_notes' | 'read_note' | 'run_js';
}

export interface AgentToolSpec {
  name: string;
  class: ToolClass;
  definition: ModelTool;
  /** Required string arguments; a call missing one is refused before it runs. */
  required: string[];
  target: HubTarget | LocalTarget;
}

function tool(
  name: string,
  description: string,
  properties: Record<string, { type: string; description: string }>,
  required: string[]
): ModelTool {
  return {
    type: 'function',
    function: { name, description, parameters: { type: 'object', properties, required } },
  };
}

const str = (description: string) => ({ type: 'string', description });
const int = (description: string) => ({ type: 'integer', description });

const SPECS: AgentToolSpec[] = [
  {
    name: 'search_notes',
    class: 'read',
    required: ['query'],
    definition: tool(
      'search_notes',
      'Search the notes the user shared with agents. Returns ids, titles and snippets.',
      { query: str('Words to look for in note titles and contents') },
      ['query']
    ),
    target: { kind: 'local', local: 'search_notes' },
  },
  {
    name: 'read_note',
    class: 'read',
    required: ['id'],
    definition: tool(
      'read_note',
      'Read one shared note by the id search_notes returned.',
      { id: str('Note id') },
      ['id']
    ),
    target: { kind: 'local', local: 'read_note' },
  },
  {
    name: 'list_files',
    class: 'read',
    required: [],
    definition: tool(
      'list_files',
      'List files and folders in a workspace directory.',
      { path: str('Directory relative to the workspace root (default ".")') },
      []
    ),
    target: {
      kind: 'hub',
      tool: 'filesystem',
      params: (a) => ({ action: 'list', path: typeof a.path === 'string' ? a.path : '.' }),
    },
  },
  {
    name: 'read_file',
    class: 'read',
    required: ['path'],
    definition: tool(
      'read_file',
      'Read a text file in the workspace.',
      { path: str('File path relative to the workspace root') },
      ['path']
    ),
    target: { kind: 'hub', tool: 'filesystem', params: (a) => ({ action: 'read', path: a.path }) },
  },
  {
    name: 'search_files',
    class: 'read',
    required: ['pattern'],
    definition: tool(
      'search_files',
      'Find workspace files by glob pattern, for example "src/**/*.ts".',
      { pattern: str('Relative glob pattern') },
      ['pattern']
    ),
    target: {
      kind: 'hub',
      tool: 'filesystem',
      params: (a) => ({ action: 'search', pattern: a.pattern }),
    },
  },
  {
    name: 'find_log_files',
    class: 'read',
    required: [],
    definition: tool(
      'find_log_files',
      'Find log files in the workspace.',
      { pattern: str('Relative glob pattern (default "**/*.log")') },
      []
    ),
    target: {
      kind: 'hub',
      tool: 'find_log_files',
      params: (a) => (typeof a.pattern === 'string' ? { pattern: a.pattern } : {}),
    },
  },
  {
    name: 'read_log_file',
    class: 'read',
    required: ['logPath'],
    definition: tool(
      'read_log_file',
      'Read the last lines of a workspace log file.',
      {
        logPath: str('Log file path relative to the workspace root'),
        lines: int('How many lines from the end (default 100)'),
      },
      ['logPath']
    ),
    target: {
      kind: 'hub',
      tool: 'read_log_file',
      params: (a) => ({
        logPath: a.logPath,
        ...(Number.isInteger(a.lines)
          ? { lines: Math.min(Math.max(a.lines as number, 1), 500) }
          : {}),
      }),
    },
  },
  {
    name: 'rag_search',
    class: 'read',
    required: ['query'],
    definition: tool(
      'rag_search',
      'Search the indexed document collection (only if RAG is enabled on the hub).',
      { query: str('Search query') },
      ['query']
    ),
    target: { kind: 'hub', tool: 'rag_search', params: (a) => ({ query: a.query }) },
  },
  {
    name: 'run_js',
    class: 'compute',
    required: ['code'],
    definition: tool(
      'run_js',
      'Run JavaScript in an isolated sandbox with no network or page access (2 s limit). Use console.log or return a value.',
      { code: str('JavaScript source') },
      ['code']
    ),
    target: { kind: 'local', local: 'run_js' },
  },
];

const BY_NAME = new Map(SPECS.map((spec) => [spec.name, spec]));

/** Agent tool labels (as shown on the agent card) mapped to the tools they grant. */
export const LABEL_TOOLS: Readonly<Record<string, readonly string[]>> = {
  'Knowledge Base': ['search_notes', 'read_note'],
  'Workspace Access': [
    'list_files',
    'read_file',
    'search_files',
    'find_log_files',
    'read_log_file',
    'rag_search',
  ],
  'Code Sandbox': ['run_js'],
};

/** The tools an agent with these labels may call. Unknown labels grant nothing. */
export function toolsForLabels(labels: readonly string[]): AgentToolSpec[] {
  const names = new Set(labels.flatMap((label) => LABEL_TOOLS[label] ?? []));
  return [...names].map((name) => BY_NAME.get(name)).filter((s): s is AgentToolSpec => !!s);
}

/** The first missing or non-string required argument, or null when the call is well formed. */
export function missingArgument(spec: AgentToolSpec, args: Record<string, unknown>): string | null {
  for (const key of spec.required) {
    const value = args[key];
    if (typeof value !== 'string' || value.trim() === '') return key;
  }
  return null;
}

// --- Local tools over notes. Only notes the user marked agentVisible are reachable. ---

const SNIPPET = 160;

export function searchSharedNotes(notes: readonly Note[], query: string, limit = 10): string {
  const needle = query.trim().toLowerCase();
  const shared = notes.filter((n) => n.agentVisible);
  if (shared.length === 0) return 'No notes are shared with agents.';

  // Plain substring matching: never build a RegExp from model or user input.
  const hits = shared.filter(
    (n) =>
      !needle || n.title.toLowerCase().includes(needle) || n.content.toLowerCase().includes(needle)
  );
  if (hits.length === 0) return `No shared notes match "${query}".`;

  return JSON.stringify(
    hits.slice(0, limit).map((n) => {
      const at = needle ? Math.max(0, n.content.toLowerCase().indexOf(needle) - 40) : 0;
      return { id: n.id, title: n.title, snippet: n.content.slice(at, at + SNIPPET) };
    }),
    null,
    2
  );
}

export function readSharedNote(notes: readonly Note[], id: string): string | null {
  const note = notes.find((n) => n.id === id && n.agentVisible);
  // Unshared and missing notes look the same, so the model cannot probe for them.
  return note ? `# ${note.title}\n\n${note.content}` : null;
}

/**
 * Turn a `/query_project` response into what the model sees. Successful MCP results are
 * unwrapped to their text; failures carry the hub's message (422/500, see tool-result.ts).
 */
export function describeHubResult(httpOk: boolean, body: unknown): { ok: boolean; output: string } {
  const record = (body && typeof body === 'object' ? body : {}) as {
    status?: unknown;
    data?: unknown;
  };
  if (!httpOk || record.status !== 'success') {
    const detail = typeof record.data === 'string' ? record.data : 'the hub refused the call';
    return { ok: false, output: detail };
  }

  const data = record.data as { content?: unknown } | undefined;
  if (data && Array.isArray(data.content)) {
    const texts = data.content
      .map((item) => (item as { text?: unknown })?.text)
      .filter((t): t is string => typeof t === 'string');
    if (texts.length > 0) return { ok: true, output: texts.join('\n') };
  }
  return { ok: true, output: JSON.stringify(record.data ?? null, null, 2) };
}
