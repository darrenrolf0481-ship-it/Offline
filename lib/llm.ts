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
