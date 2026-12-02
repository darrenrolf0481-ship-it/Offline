/**
 * Owns the single GitHub MCP connection and makes sure it always belongs to the token
 * the user last supplied.
 *
 * Previously the adapter cached the first client forever, so reconnecting with a
 * different GitHub token kept acting as the original account. Here:
 *  - a different token closes the old client before the new one connects, so a failed
 *    switch never falls back to the previous account;
 *  - the token is identified by a SHA-256 fingerprint held in memory, never stored or
 *    logged in clear;
 *  - connects are serialised, so two concurrent setups cannot leave two live clients.
 */
import crypto from 'crypto';

export interface ClosableClient {
  close: () => Promise<void>;
}

export type ConnectFn<C extends ClosableClient> = (token: string) => Promise<C>;

export function fingerprintToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export interface GithubConnection<C extends ClosableClient> {
  /** Returns a client authenticated with `token`, reconnecting if the token changed. */
  get: (token: string) => Promise<C>;
  /**
   * Closes `client` if it is still the current one. Callers use this when a client they
   * obtained turns out to be broken; it never closes a newer connection.
   */
  release: (client: C) => Promise<void>;
}

export function createGithubConnection<C extends ClosableClient>(
  connect: ConnectFn<C>
): GithubConnection<C> {
  let current: { client: C; fingerprint: string } | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const closeCurrent = async () => {
    const previous = current;
    current = null;
    if (!previous) return;
    try {
      await previous.client.close();
    } catch (err) {
      console.error('Failed to close the previous GitHub MCP client:', (err as Error).message);
    }
  };

  // Every operation runs after the previous one settles, whether it succeeded or not.
  const serialise = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  return {
    get: (token) =>
      serialise(async () => {
        if (!token) throw new Error('A GitHub token is required to connect to GitHub MCP');
        const fingerprint = fingerprintToken(token);
        if (current?.fingerprint === fingerprint) return current.client;

        await closeCurrent();
        const client = await connect(token);
        current = { client, fingerprint };
        return client;
      }),
    release: (client) =>
      serialise(async () => {
        if (current?.client === client) await closeCurrent();
      }),
  };
}

/** Variables the GitHub MCP child process may inherit besides the SDK's minimal defaults. */
const CHILD_ENV_PASSTHROUGH =
  /^(HTTPS?_PROXY|NO_PROXY|https?_proxy|no_proxy|npm_config_.+|NODE_EXTRA_CA_CERTS|GITHUB_API_URL)$/;

/**
 * Environment for the GitHub MCP child: the token plus proxy/npm settings only, so hub
 * secrets in `process.env` are not handed to a process fetched by `npx`.
 */
export function githubChildEnv(
  token: string,
  env: NodeJS.ProcessEnv = process.env
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && CHILD_ENV_PASSTHROUGH.test(key)) out[key] = value;
  }
  out.GITHUB_PERSONAL_ACCESS_TOKEN = token;
  return out;
}
