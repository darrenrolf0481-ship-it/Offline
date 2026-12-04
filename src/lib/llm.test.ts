import { describe, expect, it, vi } from 'vitest';

import { isRemoteModel, pickInstalledModel, streamChatTurn } from '../../lib/llm';

function client(parts: unknown[]) {
  const abort = vi.fn();
  return {
    abort,
    chat: vi.fn(async () => {
      const iterable = {
        abort,
        async *[Symbol.asyncIterator]() {
          for (const part of parts) yield part;
        },
      };
      return iterable;
    }),
  };
}

describe('streamChatTurn', () => {
  it('streams text and collects tool calls, parsing string arguments', async () => {
    const c = client([
      { message: { content: 'Look' } },
      { message: { content: 'ing' } },
      {
        message: {
          tool_calls: [
            { function: { name: 'read_file', arguments: { path: 'a.md' } } },
            { function: { name: 'list_files', arguments: '{"path":"src"}' } },
            { function: { name: 'bad', arguments: '{not json' } },
            { function: {} },
          ],
        },
      },
    ]);
    const deltas: string[] = [];
    const turn = await streamChatTurn(c, { model: 'm' }, (t) => deltas.push(t));

    expect(c.chat).toHaveBeenCalledWith({ model: 'm', stream: true });
    expect(deltas).toEqual(['Look', 'Looking']);
    expect(turn).toEqual({
      content: 'Looking',
      toolCalls: [
        { name: 'read_file', arguments: { path: 'a.md' } },
        { name: 'list_files', arguments: { path: 'src' } },
        { name: 'bad', arguments: {} },
      ],
    });
  });

  it('aborts the stream when cancelled', async () => {
    const controller = new AbortController();
    const c = client([{ message: { content: 'a' } }, { message: { content: 'b' } }]);
    const pending = streamChatTurn(c, {}, () => controller.abort(), controller.signal);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(c.abort).toHaveBeenCalled();
  });
});

describe('streamChatTurn cancel', () => {
  it('aborts a stalled stream immediately instead of waiting for the next chunk', async () => {
    const controller = new AbortController();
    let release: () => void = () => {};
    const stall = new Promise<void>((r) => (release = r));
    const abort = vi.fn(() => release());
    const c = {
      chat: vi.fn(async () => ({
        abort,
        async *[Symbol.asyncIterator]() {
          yield { message: { content: 'Working' } };
          await stall; // the real client rejects here once abort() cancels the fetch
          throw new DOMException('aborted', 'AbortError');
        },
      })),
    };
    const pending = streamChatTurn(c, {}, () => controller.abort(), controller.signal);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(abort).toHaveBeenCalled();
  });
});

describe('isRemoteModel', () => {
  it('recognises Ollama cloud models', () => {
    expect(isRemoteModel('deepseek-v4-pro:cloud')).toBe(true);
    expect(isRemoteModel('gemma4:31b-cloud')).toBe(true);
    expect(isRemoteModel('anything', 'https://ollama.com')).toBe(true);
    expect(isRemoteModel('llama3.1')).toBe(false);
    expect(isRemoteModel('qwen2.5:7b')).toBe(false);
    expect(isRemoteModel('cloudy-model:latest')).toBe(false);
  });
});

describe('pickInstalledModel', () => {
  const m = (name: string, capabilities?: string[], remoteHost?: string) => ({
    name,
    capabilities,
    remoteHost,
  });

  it('keeps an installed model, matching Ollama ":latest" names', () => {
    expect(pickInstalledModel('llama3.1', [m('llama3.1:latest')], 'llama3.1')).toBeNull();
  });

  it('prefers a local model that reports tool support', () => {
    const installed = [m('phi3:mini', ['completion']), m('JOSIE:latest', ['completion', 'tools'])];
    expect(pickInstalledModel('llama3.1', installed, 'llama3.1')).toBe('JOSIE:latest');
  });

  it('falls back to known families when capabilities are not reported', () => {
    expect(pickInstalledModel('llama3.1', [m('phi3:mini'), m('qwen2.5:7b')], 'llama3.1')).toBe(
      'qwen2.5:7b'
    );
    expect(pickInstalledModel('llama3.1', [m('phi3:mini')], 'llama3.1')).toBe('phi3:mini');
  });

  it('never picks a cloud model automatically', () => {
    const installed = [
      m('deepseek-v4-pro:cloud', ['tools'], 'https://ollama.com'),
      m('gemma4:31b-cloud', ['tools']),
      m('phi3:mini', ['completion']),
    ];
    expect(pickInstalledModel('llama3.1', installed, 'llama3.1')).toBe('phi3:mini');
    expect(pickInstalledModel('llama3.1', installed.slice(0, 2), 'llama3.1')).toBeNull();
  });

  it('never overrides a model the user chose, or acts with nothing installed', () => {
    expect(pickInstalledModel('mistral', [m('phi3:mini')], 'llama3.1')).toBeNull();
    expect(pickInstalledModel('llama3.1', [], 'llama3.1')).toBeNull();
  });
});
