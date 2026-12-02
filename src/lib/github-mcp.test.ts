import { describe, expect, it, vi } from 'vitest';

import { createGithubConnection, fingerprintToken, githubChildEnv } from '../../lib/github-mcp';

const TOKEN_A = 'ghp_aaaaaaaaaaaaaaaaaaaa';
const TOKEN_B = 'ghp_bbbbbbbbbbbbbbbbbbbb';

function fakeConnector() {
  const clients: { token: string; close: ReturnType<typeof vi.fn> }[] = [];
  const connect = vi.fn(async (token: string) => {
    const client = { token, close: vi.fn(async () => {}) };
    clients.push(client);
    return client;
  });
  return { connect, clients };
}

describe('GitHub MCP connection', () => {
  it('reuses the client while the token is unchanged', async () => {
    const { connect } = fakeConnector();
    const conn = createGithubConnection(connect);

    const first = await conn.get(TOKEN_A);
    const second = await conn.get(TOKEN_A);

    expect(second).toBe(first);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('closes the old client and reconnects when the token changes', async () => {
    const { connect, clients } = fakeConnector();
    const conn = createGithubConnection(connect);

    const a = await conn.get(TOKEN_A);
    const b = await conn.get(TOKEN_B);

    expect(b).not.toBe(a);
    expect(b.token).toBe(TOKEN_B);
    expect(clients[0].close).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it('never falls back to the previous account when the new token fails', async () => {
    const { connect, clients } = fakeConnector();
    const conn = createGithubConnection(connect);
    await conn.get(TOKEN_A);

    connect.mockRejectedValueOnce(new Error('bad credentials'));
    await expect(conn.get(TOKEN_B)).rejects.toThrow('bad credentials');
    expect(clients[0].close).toHaveBeenCalledTimes(1);

    // Asking for the old token again must make a fresh connection, not revive the closed one.
    const again = await conn.get(TOKEN_A);
    expect(again).not.toBe(clients[0]);
    expect(connect).toHaveBeenCalledTimes(3);
  });

  it('serialises concurrent switches so only the last token stays connected', async () => {
    const { connect, clients } = fakeConnector();
    const conn = createGithubConnection(connect);

    const [a, b] = await Promise.all([conn.get(TOKEN_A), conn.get(TOKEN_B)]);

    expect(a.token).toBe(TOKEN_A);
    expect(b.token).toBe(TOKEN_B);
    expect(clients[0].close).toHaveBeenCalledTimes(1);
    expect(clients[1].close).not.toHaveBeenCalled();
  });

  it('release closes only the client it was given while it is current', async () => {
    const { connect, clients } = fakeConnector();
    const conn = createGithubConnection(connect);

    const a = await conn.get(TOKEN_A);
    await conn.get(TOKEN_B);
    await conn.release(a); // stale: must not touch the newer B client
    expect(clients[1].close).not.toHaveBeenCalled();

    await conn.release(clients[1]);
    expect(clients[1].close).toHaveBeenCalledTimes(1);
  });

  it('keeps going if closing the old client throws', async () => {
    const { connect, clients } = fakeConnector();
    const conn = createGithubConnection(connect);
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await conn.get(TOKEN_A);
      clients[0].close.mockRejectedValueOnce(new Error('already gone'));
      const b = await conn.get(TOKEN_B);
      expect(b.token).toBe(TOKEN_B);
    } finally {
      errorLog.mockRestore();
    }
  });

  it('rejects an empty token', async () => {
    const { connect } = fakeConnector();
    await expect(createGithubConnection(connect).get('')).rejects.toThrow();
    expect(connect).not.toHaveBeenCalled();
  });
});

describe('fingerprintToken', () => {
  it('is stable, distinct per token, and does not contain the token', () => {
    expect(fingerprintToken(TOKEN_A)).toBe(fingerprintToken(TOKEN_A));
    expect(fingerprintToken(TOKEN_A)).not.toBe(fingerprintToken(TOKEN_B));
    expect(fingerprintToken(TOKEN_A)).not.toContain(TOKEN_A);
  });
});

describe('githubChildEnv', () => {
  it('passes the token and proxy/npm settings but not other hub secrets', () => {
    const env = githubChildEnv(TOKEN_A, {
      HUB_TOKEN: 'hub-secret',
      OPENAI_API_KEY: 'sk-secret',
      GITHUB_PERSONAL_ACCESS_TOKEN: 'ghp_old_env_token',
      HTTPS_PROXY: 'http://proxy:3128',
      npm_config_registry: 'https://registry.example',
    });

    expect(env).toEqual({
      GITHUB_PERSONAL_ACCESS_TOKEN: TOKEN_A,
      HTTPS_PROXY: 'http://proxy:3128',
      npm_config_registry: 'https://registry.example',
    });
  });
});
