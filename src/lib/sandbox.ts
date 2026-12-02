/**
 * Run user-authored JavaScript away from the application origin.
 *
 * The iframe has an opaque origin (sandbox="allow-scripts" without
 * allow-same-origin), and its CSP denies network connections. A Worker keeps
 * synchronous loops off the UI thread and can be destroyed on timeout.
 * This is defense-in-depth, not a substitute for an OS-level sandbox.
 */
export async function executeSandboxCode(code: string, timeoutMs = 2000): Promise<string[]> {
  if (typeof document === 'undefined' || typeof Worker === 'undefined') {
    return ['RUNTIME ERROR: Isolated JavaScript execution is unavailable in this browser.'];
  }

  return new Promise((resolve) => {
    const output: string[] = [];
    const frame = document.createElement('iframe');
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      frame.remove();
    };

    const finish = (extra?: string) => {
      if (settled) return;
      settled = true;
      if (extra) output.push(extra);
      cleanup();
      resolve(output);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow || !event.data || typeof event.data !== 'object') {
        return;
      }
      const message = event.data as { type?: string; value?: unknown };
      if (message.type === 'log' && typeof message.value === 'string') {
        if (output.length < 100) output.push(message.value.slice(0, 4000));
      } else if (message.type === 'done') {
        finish();
      } else if (message.type === 'error' && typeof message.value === 'string') {
        output.push(`RUNTIME ERROR: ${message.value.slice(0, 1000)}`);
        finish();
      }
    };

    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10000px;top:-10000px;border:0';
    frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><script>
      (() => {
        let worker;
        const workerSource = ${JSON.stringify(`
          const block = (name) => { try { Object.defineProperty(self, name, { value: undefined, configurable: false }); } catch {} };
          ['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','Worker','SharedWorker','WebTransport','RTCPeerConnection'].forEach(block);
          const safeString = (value) => {
            try {
              if (typeof value === 'string') return value;
              if (value instanceof Error) return value.stack || value.message;
              const json = JSON.stringify(value, null, 2);
              return json === undefined ? String(value) : json;
            } catch { return String(value); }
          };
          const emit = (type, value) => self.postMessage({ type, value });
          console.log = (...args) => emit('log', args.map(safeString).join(' '));
          console.error = (...args) => emit('log', 'ERROR: ' + args.map(safeString).join(' '));
          self.onmessage = async (event) => {
            try {
              const result = new Function(event.data.code)();
              const value = result && typeof result.then === 'function' ? await result : result;
              if (value !== undefined) emit('log', 'RESULT: ' + safeString(value));
              emit('done');
            } catch (error) {
              emit('error', error instanceof Error ? error.message : String(error));
            }
          };
        `)};
        window.addEventListener('message', (event) => {
          if (event.source !== parent || !event.data || event.data.type !== 'run' || typeof event.data.code !== 'string') return;
          try {
            const blob = new Blob([workerSource], { type: 'text/javascript' });
            const url = URL.createObjectURL(blob);
            worker = new Worker(url);
            worker.onmessage = (message) => parent.postMessage(message.data, '*');
            worker.onerror = (error) => parent.postMessage({ type: 'error', value: error.message || 'Worker failed' }, '*');
            worker.postMessage({ code: event.data.code });
          } catch (error) {
            parent.postMessage({ type: 'error', value: error instanceof Error ? error.message : String(error) }, '*');
          }
        });
        window.addEventListener('unload', () => { if (worker) worker.terminate(); });
      })();
    <\/script>`;

    window.addEventListener('message', onMessage);
    document.body.appendChild(frame);
    timer = setTimeout(
      () => finish(`RUNTIME ERROR: Execution timed out after ${timeoutMs} ms.`),
      timeoutMs
    );
    frame.addEventListener(
      'load',
      () => {
        frame.contentWindow?.postMessage({ type: 'run', code }, '*');
      },
      { once: true }
    );
  });
}
