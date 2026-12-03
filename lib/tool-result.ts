/**
 * Decide whether a tool *reported* a failure.
 *
 * Tools rarely throw. The vendored tools catch their own errors and return a normal
 * MCP result whose text is `{"success": false, "error": ...}`, and GitHub MCP tools
 * return `{ isError: true, content: [...] }`. Without looking inside the result, the
 * dispatcher answered both with HTTP 200 and `status: 'success'`.
 */

const MAX_MESSAGE = 500;

function textOf(content: unknown): string | null {
  if (!Array.isArray(content)) return null;
  const first = content.find(
    (item): item is { type: string; text: string } =>
      !!item &&
      typeof item === 'object' &&
      (item as { type?: unknown }).type === 'text' &&
      typeof (item as { text?: unknown }).text === 'string'
  );
  return first ? first.text : null;
}

function reportedFailure(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const record = payload as { success?: unknown; error?: unknown; message?: unknown };
  if (record.success !== false) return null;
  const detail = typeof record.error === 'string' ? record.error : record.message;
  return typeof detail === 'string' && detail ? detail : 'The tool reported a failure.';
}

/** The failure message a tool result carries, or null when it succeeded. */
export function toolResultError(result: unknown): string | null {
  if (!result || typeof result !== 'object') return null;
  const record = result as { isError?: unknown; content?: unknown };
  const text = textOf(record.content);

  let message: string | null = null;
  if (record.isError === true) {
    message = text || 'The tool reported an error.';
  } else if (text !== null) {
    try {
      message = reportedFailure(JSON.parse(text));
    } catch {
      message = null; // plain-text output is a success
    }
  } else {
    message = reportedFailure(result);
  }

  return message === null ? null : message.slice(0, MAX_MESSAGE);
}
