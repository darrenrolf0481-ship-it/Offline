// @vitest-environment jsdom
/**
 * Parent-side tests for executeSandboxCode.
 *
 * jsdom does not run the iframe's srcdoc script or Workers, so these tests do not prove
 * isolation: they act as the sandbox frame by dispatching the messages it would send, and
 * check what the app does with them (source check, caps, timeout, cleanup). Isolation itself
 * (no network, no parent storage) has to be checked in a real browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { executeSandboxCode } from './sandbox';

function sandboxFrame(): HTMLIFrameElement {
  const frame = document.querySelector<HTMLIFrameElement>('iframe[sandbox]');
  if (!frame) throw new Error('sandbox iframe was not created');
  return frame;
}

/** Send a message to the app as if it came from `source` (the sandbox frame by default). */
function fromFrame(data: unknown, source: Window | null = sandboxFrame().contentWindow) {
  window.dispatchEvent(new MessageEvent('message', { data, source }));
}

describe('executeSandboxCode', () => {
  beforeEach(() => {
    vi.stubGlobal('Worker', class {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('refuses to run when the browser has no Worker', async () => {
    vi.stubGlobal('Worker', undefined);
    expect(await executeSandboxCode('1')).toEqual([
      'RUNTIME ERROR: Isolated JavaScript execution is unavailable in this browser.',
    ]);
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('creates an opaque-origin frame whose CSP denies network access', () => {
    void executeSandboxCode('1');
    const frame = sandboxFrame();
    // allow-scripts without allow-same-origin gives the frame an opaque origin.
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(frame.srcdoc).toContain("default-src 'none'");
    expect(frame.srcdoc).toContain("connect-src 'none'");
    for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts']) {
      expect(frame.srcdoc).toContain(name);
    }
  });

  it('sends the code to the frame once it loads', () => {
    void executeSandboxCode('console.log(1)');
    const frame = sandboxFrame();
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');
    frame.dispatchEvent(new Event('load'));
    expect(post).toHaveBeenCalledWith({ type: 'run', code: 'console.log(1)' }, '*');
  });

  it('collects log lines until done, then removes the frame', async () => {
    const pending = executeSandboxCode('x');
    fromFrame({ type: 'log', value: 'hello' });
    fromFrame({ type: 'log', value: 'RESULT: 3' });
    fromFrame({ type: 'done' });
    expect(await pending).toEqual(['hello', 'RESULT: 3']);
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('ignores messages that do not come from its own frame', async () => {
    const pending = executeSandboxCode('x');
    const frame = sandboxFrame().contentWindow;
    fromFrame({ type: 'log', value: 'forged' }, window);
    fromFrame({ type: 'done' }, null);
    fromFrame('not an object');
    fromFrame({ type: 'log', value: 42 });
    fromFrame({ type: 'log', value: 'real' }, frame);
    fromFrame({ type: 'done' }, frame);
    expect(await pending).toEqual(['real']);
  });

  it('keeps at most 100 lines of at most 4000 characters', async () => {
    const pending = executeSandboxCode('x');
    fromFrame({ type: 'log', value: 'y'.repeat(10_000) });
    for (let i = 0; i < 150; i++) fromFrame({ type: 'log', value: `line ${i}` });
    fromFrame({ type: 'done' });
    const output = await pending;
    expect(output).toHaveLength(100);
    expect(output[0]).toBe('y'.repeat(4000));
    expect(output[99]).toBe('line 98');
  });

  it('reports a runtime error, capped at 1000 characters, and stops', async () => {
    const pending = executeSandboxCode('x');
    const frame = sandboxFrame().contentWindow;
    fromFrame({ type: 'log', value: 'before' }, frame);
    fromFrame({ type: 'error', value: 'e'.repeat(2000) }, frame);
    fromFrame({ type: 'log', value: 'after' }, frame);
    expect(await pending).toEqual(['before', `RUNTIME ERROR: ${'e'.repeat(1000)}`]);
  });

  it('times out, keeps output so far, and removes the frame', async () => {
    vi.useFakeTimers();
    const pending = executeSandboxCode('while (true) {}', 50);
    fromFrame({ type: 'log', value: 'partial' });
    await vi.advanceTimersByTimeAsync(50);
    expect(await pending).toEqual(['partial', 'RUNTIME ERROR: Execution timed out after 50 ms.']);
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('stops listening once it has finished', async () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const pending = executeSandboxCode('x');
    fromFrame({ type: 'done' });
    await pending;
    expect(remove).toHaveBeenCalledWith('message', expect.any(Function));
  });
});
