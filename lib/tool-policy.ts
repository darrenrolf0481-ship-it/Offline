/**
 * Tool dispatch policy for `POST /query_project`.
 *
 * The hub exposes the tool registry over HTTP, and that registry contains tools
 * that execute arbitrary commands. Policy lives here, as pure functions, so it is
 * covered by unit tests and cannot drift away from the route.
 */

/** Tools that can run code or mutate the machine. Opt-in via HUB_ENABLE_EXEC_TOOLS. */
export const EXECUTION_TOOLS: ReadonlySet<string> = new Set([
  'shell',
  'git',
  'nodejs',
  'python',
  'kubernetes',
  'kubectl',
  'terraform',
  'automation',
  'testing',
  'diagnostics',
]);

export function isToolExposed(toolName: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!EXECUTION_TOOLS.has(toolName)) return true;
  const flag = (env.HUB_ENABLE_EXEC_TOOLS || '').toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes';
}

export interface ToolParamsResult {
  ok: boolean;
  value: Record<string, unknown>;
  error?: string;
}

function fail(error: string): ToolParamsResult {
  return { ok: false, value: {}, error };
}

export function parseToolParams(raw: unknown): ToolParamsResult {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: {} };

  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return { ok: true, value: raw as Record<string, unknown> };
  }

  if (typeof raw !== 'string') {
    return fail('tool_params_json must be an object or a JSON string');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail('tool_params_json is not valid JSON');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('tool_params_json must decode to an object');
  }

  return { ok: true, value: parsed as Record<string, unknown> };
}

interface ZodLikeIssue {
  path?: (string | number)[];
  message?: string;
}

interface ZodLikeSchema {
  safeParse: (input: unknown) => {
    success: boolean;
    data?: Record<string, unknown>;
    error?: { issues?: ZodLikeIssue[] };
  };
}

function isZodLike(schema: unknown): schema is ZodLikeSchema {
  return typeof (schema as ZodLikeSchema | undefined)?.safeParse === 'function';
}

/**
 * Validate parameters against the tool's own zod schema. Tools that do not ship a
 * schema are passed through untouched — the exposure policy is the guard for those.
 */
export function validateToolParams(
  schema: unknown,
  params: Record<string, unknown>
): ToolParamsResult {
  if (!isZodLike(schema)) return { ok: true, value: params };

  try {
    const result = schema.safeParse(params);
    if (result.success) return { ok: true, value: result.data ?? params };

    const issues = result.error?.issues ?? [];
    const detail = issues
      .map((issue) => `${issue.path?.join('.') || 'params'}: ${issue.message || 'invalid'}`)
      .join('; ');
    return fail(detail || 'parameters do not match the tool schema');
  } catch {
    return fail('parameters could not be validated');
  }
}
