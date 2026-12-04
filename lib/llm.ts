/**
 * Token-by-token chat against a local Ollama instance.
 *
 * The UI used `stream: false` everywhere, which means a local 8B model on CPU
 * produced no visible output for tens of seconds. This helper appends each chunk
 * and hands the accumulated text to the caller so React can re-render as it grows.
 */

export interface StreamingChatClient {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  chat: (params: any) => Promise<any>;
}

export async function streamChat(
  client: StreamingChatClient,
  params: Record<string, unknown>,
  onDelta: (fullText: string) => void
): Promise<string> {
  const stream = (await client.chat({ ...params, stream: true })) as AsyncIterable<{
    message?: { content?: string };
  }>;

  let full = '';
  for await (const part of stream) {
    const delta = part?.message?.content;
    if (!delta) continue;
    full += delta;
    onDelta(full);
  }

  return full;
}

export interface ToolCallRequest {
  name: string;
  arguments: Record<string, unknown>;
}

export interface ChatTurn {
  content: string;
  toolCalls: ToolCallRequest[];
}

type StreamPart = {
  message?: {
    content?: string;
    tool_calls?: { function?: { name?: unknown; arguments?: unknown } }[];
  };
};

function parseArguments(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* fall through: malformed arguments become {} and fail tool validation */
    }
  }
  return {};
}

/**
 * One streamed model turn that may request tools. Text deltas go to `onDelta`; tool calls
 * (which Ollama sends whole, usually in the last chunk) are collected. Aborting `signal`
 * stops the stream and rejects with an AbortError.
 */
export async function streamChatTurn(
  client: StreamingChatClient,
  params: Record<string, unknown>,
  onDelta: (fullText: string) => void,
  signal?: AbortSignal
): Promise<ChatTurn> {
  const stream = (await client.chat({ ...params, stream: true })) as AsyncIterable<StreamPart> & {
    abort?: () => void;
  };

  // Abort the HTTP stream as soon as the run is cancelled, not when the next chunk arrives:
  // a stalled model may not send one for a long time.
  const onAbort = () => stream.abort?.();
  if (signal?.aborted) onAbort();
  signal?.addEventListener('abort', onAbort);

  let content = '';
  const toolCalls: ToolCallRequest[] = [];
  try {
    for await (const part of stream) {
      if (signal?.aborted) break;
      const delta = part?.message?.content;
      if (delta) {
        content += delta;
        onDelta(content);
      }
      for (const call of part?.message?.tool_calls ?? []) {
        const name = call?.function?.name;
        if (typeof name === 'string' && name) {
          toolCalls.push({ name, arguments: parseArguments(call.function?.arguments) });
        }
      }
    }
  } catch (err) {
    if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError');
    throw err;
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
  if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError');

  return { content, toolCalls };
}

/** Model families known to support tool calling, for Ollama versions that omit `capabilities`. */
export const TOOL_CAPABLE_MODELS = ['llama3.1', 'llama3.2', 'llama3.3', 'qwen2.5', 'mistral-nemo'];

export interface InstalledModel {
  name: string;
  /** Reported by newer Ollama versions, e.g. ["completion", "tools"]. */
  capabilities?: string[];
  /** Set for models that run on a remote host (Ollama cloud models). */
  remoteHost?: string;
}

const withoutLatest = (name: string) => name.replace(/:latest$/, '');
const family = (name: string) => name.split(':')[0];

/**
 * True for Ollama cloud models (`deepseek-v4-pro:cloud`, `gemma4:31b-cloud`): prompts sent
 * to them leave the machine.
 */
export function isRemoteModel(name: string, remoteHost?: string): boolean {
  if (remoteHost) return true;
  const tag = name.includes(':') ? name.slice(name.lastIndexOf(':') + 1) : '';
  return tag === 'cloud' || tag.endsWith('-cloud');
}

function canCallTools(model: InstalledModel): boolean {
  return model.capabilities
    ? model.capabilities.includes('tools')
    : TOOL_CAPABLE_MODELS.includes(family(model.name));
}

/**
 * The model to use when the configured one is not installed. Only the untouched default is
 * swapped (a model the user picked is kept even if missing), and a cloud model is never
 * picked automatically. A tool-capable local model is preferred, then any local one.
 * Returns null when no change is needed.
 */
export function pickInstalledModel(
  current: string,
  installed: InstalledModel[],
  defaultModel: string
): string | null {
  const isInstalled = installed.some(
    (m) => m.name === current || withoutLatest(m.name) === withoutLatest(current)
  );
  if (isInstalled || current !== defaultModel) return null;
  const local = installed.filter((m) => !isRemoteModel(m.name, m.remoteHost));
  return (local.find(canCallTools) ?? local[0])?.name ?? null;
}
