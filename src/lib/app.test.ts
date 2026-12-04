import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createHubApp, type HubTool } from '../../lib/app';

const TOKEN = 'test-hub-token';

const tools: HubTool[] = [
  { name: 'filesystem', handler: async (args) => ({ received: args }) },
  { name: 'shell', handler: async () => ({ executed: true }) },
  { name: 'npm', handler: async () => ({ executed: true }) },
  { name: 'run_tests', handler: async () => ({ executed: true }) },
  {
    name: 'read_log_file',
    handler: async () => ({
      content: [{ type: 'text', text: JSON.stringify({ success: false, error: 'ENOENT' }) }],
    }),
  },
  {
    name: 'rag_status',
    handler: async () => {
      throw new Error('index corrupt');
    },
  },
];

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  // Execution tools are opt-in, so the default environment has to refuse them.
  vi.stubEnv('HUB_ENABLE_EXEC_TOOLS', '');

  const app = createHubApp({
    hubToken: TOKEN,
    allowedOrigins: ['http://allowed.example'],
    ollamaTarget: 'http://127.0.0.1:9',
    allowedHosts: ['phone.lan'],
    tools,
    pathRoots: { workspace: process.cwd() },
  });

  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  vi.unstubAllEnvs();
});

const post = (
  path: string,
  body: unknown,
  { token, origin }: { token?: string; origin?: string } = {}
) =>
  fetch(baseUrl + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'X-Hub-Token': token } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    body: JSON.stringify(body),
  });

describe('createHubApp', () => {
  it('answers the heartbeat without a token', async () => {
    const res = await fetch(baseUrl + '/heartbeat');

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ status: 'alive', service: 'offline-hub' });
  });

  it('rejects dispatcher calls without a token', async () => {
    const res = await post('/query_project', { tool_name: 'filesystem' });

    expect(res.status).toBe(401);
  });

  it('rejects a wrong token', async () => {
    const res = await post(
      '/query_project',
      { tool_name: 'filesystem' },
      { token: 'not-the-token' }
    );

    expect(res.status).toBe(401);
  });

  it('refuses execution tools unless they are enabled', async () => {
    const res = await post('/query_project', { tool_name: 'shell' }, { token: TOKEN });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({
      data: expect.stringContaining('HUB_ENABLE_EXEC_TOOLS'),
    });
  });

  it.each(['npm', 'run_tests'])(
    'refuses registered execution tool %s by default',
    async (tool_name) => {
      const res = await post('/query_project', { tool_name }, { token: TOKEN });
      expect(res.status).toBe(403);
    }
  );

  it('refuses a path outside the workspace before the tool runs', async () => {
    const res = await post(
      '/query_project',
      { tool_name: 'filesystem', tool_params_json: { action: 'read', path: '../outside.txt' } },
      { token: TOKEN }
    );
    expect(res.status).toBe(403);
  });

  it('refuses shell get_environment even with execution tools enabled', async () => {
    vi.stubEnv('HUB_ENABLE_EXEC_TOOLS', '1');
    try {
      const denied = await post(
        '/query_project',
        { tool_name: 'shell', tool_params_json: { action: 'get_environment' } },
        { token: TOKEN }
      );
      expect(denied.status).toBe(403);

      const allowed = await post(
        '/query_project',
        { tool_name: 'shell', tool_params_json: { action: 'which' } },
        { token: TOKEN }
      );
      expect(allowed.status).toBe(200);
    } finally {
      vi.stubEnv('HUB_ENABLE_EXEC_TOOLS', '');
    }
  });

  it('runs an exposed tool and returns its result', async () => {
    const res = await post(
      '/query_project',
      { tool_name: 'filesystem', tool_params_json: { action: 'list', path: '.' } },
      { token: TOKEN }
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; data: { received: unknown } };
    expect(body.status).toBe('success');
    expect(body.data.received).toEqual({ action: 'list', path: '.' });
  });

  it('answers 422 with the message when a tool reports a failure', async () => {
    const res = await post(
      '/query_project',
      { tool_name: 'read_log_file', tool_params_json: { logPath: 'app.log' } },
      { token: TOKEN }
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as { status: string; data: string };
    expect(body).toMatchObject({ status: 'error', data: 'ENOENT' });
  });

  it('answers 500 when a tool throws', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await post('/query_project', { tool_name: 'rag_status' }, { token: TOKEN });
      expect(res.status).toBe(500);
      expect(await res.json()).toMatchObject({ status: 'error', data: 'index corrupt' });
    } finally {
      errorLog.mockRestore();
    }
  });

  it('rejects malformed params before dispatch', async () => {
    const res = await post(
      '/query_project',
      { tool_name: 'filesystem', tool_params_json: '{"action":' },
      { token: TOKEN }
    );

    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown tool', async () => {
    const res = await post('/query_project', { tool_name: 'nope' }, { token: TOKEN });

    expect(res.status).toBe(404);
  });

  it('token-gates the Ollama proxy', async () => {
    const res = await post('/api/ollama/api/chat', { model: 'llama3' });

    expect(res.status).toBe(401);
  });

  it('does not grant CORS access to an unlisted origin', async () => {
    const res = await post(
      '/query_project',
      { tool_name: 'filesystem' },
      { token: TOKEN, origin: 'https://evil.example' }
    );

    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('reports GitHub MCP as unavailable when no source is wired', async () => {
    const res = await post('/api/setup-mcp-github', { token: 'a'.repeat(20) }, { token: TOKEN });

    expect(res.status).toBe(503);
  });

  it('drops the previous account tools when a GitHub reconnect fails', async () => {
    let registered: HubTool[] = [{ name: 'gh_old_account', handler: async () => ({}) }];
    const app = createHubApp({
      hubToken: TOKEN,
      allowedOrigins: ['http://allowed.example'],
      ollamaTarget: 'http://127.0.0.1:9',
      tools,
      pathRoots: { workspace: process.cwd() },
      githubTools: { load: async () => [], set: (t) => (registered = t), get: () => registered },
    });
    const ghServer = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    try {
      const { port } = ghServer.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/setup-mcp-github`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Hub-Token': TOKEN },
        body: JSON.stringify({ token: 'b'.repeat(20) }),
      });
      expect(res.status).toBe(502);
      expect(registered).toEqual([]);
    } finally {
      await new Promise<void>((resolve) => ghServer.close(() => resolve()));
    }
  });

  it('answers 404 when the agency agents folder is missing', async () => {
    const app = createHubApp({
      hubToken: TOKEN,
      allowedOrigins: ['http://allowed.example'],
      ollamaTarget: 'http://127.0.0.1:9',
      tools,
      pathRoots: { workspace: process.cwd() },
      agencyAgentsDir: '/nonexistent/agency-agents-repo',
    });
    const missing = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    try {
      const { port } = missing.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/agency-agents`, {
        headers: { 'X-Hub-Token': TOKEN },
      });
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ status: 'error' });
    } finally {
      await new Promise<void>((resolve) => missing.close(() => resolve()));
    }
  });

  it('parses the agency agents once and serves later requests from cache', async () => {
    const get = () =>
      fetch(baseUrl + '/api/agency-agents', { headers: { 'X-Hub-Token': TOKEN } }).then((r) =>
        r.json()
      );

    const first = await get();
    expect(first.status).toBe('success');
    expect(first.agents.length).toBeGreaterThan(0);

    const readFile = vi.spyOn(fs, 'readFileSync');
    try {
      const second = await get();
      expect(second).toEqual(first);
      expect(readFile).not.toHaveBeenCalled();
    } finally {
      readFile.mockRestore();
    }
  });

  describe('Host header check', () => {
    // fetch() will not let a caller set Host, so use node:http directly.
    const getWithHost = (path: string, host: string) =>
      new Promise<number>((resolve, reject) => {
        const req = http.get(baseUrl + path, { headers: { Host: host } }, (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        });
        req.on('error', reject);
      });

    it('refuses a DNS-rebound hostname before any route runs', async () => {
      expect(await getWithHost('/heartbeat', 'attacker.example:3005')).toBe(403);
      expect(await getWithHost('/api/agency-agents', 'attacker.example')).toBe(403);
    });

    it('serves loopback, IP and configured hostnames', async () => {
      expect(await getWithHost('/heartbeat', 'localhost:3005')).toBe(200);
      expect(await getWithHost('/heartbeat', '192.168.1.20:3005')).toBe(200);
      expect(await getWithHost('/heartbeat', 'phone.lan:3005')).toBe(200);
    });
  });
});
