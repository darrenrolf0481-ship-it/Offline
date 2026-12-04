/**
 * HTTP surface of the hub, independent of how it is bootstrapped.
 *
 * `createHubApp` only builds the Express app: it never listens and never touches
 * Vite or `dist/`. `server.ts` stays a bootstrap that reads the process environment,
 * and tests can drive the real routes on an ephemeral port.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import express from 'express';
import matter from 'gray-matter';
import { createProxyMiddleware } from 'http-proxy-middleware';

import { isAllowedHost } from './host-check';
import { isToolExposed, parseToolParams, validateToolParams } from './tool-policy';
import { checkToolAccess, type PathRoots } from './tool-paths';
import { toolResultError } from './tool-result';

/**
 * Structural shape of a dispatchable tool. Params are validated against the tool's
 * own `inputSchema` before the handler runs, so the dispatcher only needs this much.
 */
export interface HubTool {
  name: string;
  description?: string;
  inputSchema?: unknown;
  handler: (args: Record<string, unknown>) => Promise<unknown>;
}

/** GitHub MCP tools are loaded on demand, so the app needs a registry it can replace. */
export interface GithubToolSource {
  load: (token: string) => Promise<HubTool[]>;
  set: (tools: HubTool[]) => void;
  get: () => HubTool[];
}

export interface HubAppOptions {
  hubToken: string;
  allowedOrigins: string[];
  /** Loopback Ollama origin; `server.ts` validates that this never points elsewhere. */
  ollamaTarget: string;
  /** Extra hostnames accepted in the Host header (localhost and IP literals always are). */
  allowedHosts?: string[];
  tools: HubTool[];
  githubTools?: GithubToolSource;
  /** Directories that tool path parameters must stay inside (see `lib/tool-paths.ts`). */
  pathRoots: PathRoots;
  /** Where the vendored agency agents live. Defaults to `<cwd>/agency-agents-repo`. */
  agencyAgentsDir?: string;
}

const AGENCY_AGENTS_DIR = 'agency-agents-repo';

/** Constant-time comparison so a wrong token cannot be found byte by byte. */
export function tokenMatches(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return (
    providedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

export function createHubApp({
  hubToken,
  allowedOrigins,
  ollamaTarget,
  allowedHosts = [],
  tools,
  githubTools,
  pathRoots,
  agencyAgentsDir = path.join(process.cwd(), AGENCY_AGENTS_DIR),
}: HubAppOptions): express.Express {
  const app = express();
  app.disable('x-powered-by');

  // First middleware, so it also covers the page that carries the token (served by
  // server.ts after this app is built) and blocks DNS rebinding. See lib/host-check.ts.
  app.use((req, res, next) => {
    if (isAllowedHost(req.headers.host, allowedHosts)) return next();
    res
      .status(403)
      .type('text/plain')
      .send('Blocked request: this host is not allowed. Add it to ALLOWED_HOSTS to permit it.');
  });

  const requireHubToken: express.RequestHandler = (req, res, next) => {
    if (!tokenMatches(req.get('x-hub-token') || '', hubToken)) {
      res.status(401).json({
        status: 'error',
        message: 'Missing or invalid hub token. Reload the hub UI to pick up a fresh token.',
      });
      return;
    }
    next();
  };

  app.use(
    cors({
      origin: (origin, callback) => {
        // Non-browser clients (curl, local scripts) send no Origin header.
        if (!origin) return callback(null, true);
        return callback(null, allowedOrigins.includes(origin));
      },
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'X-Hub-Token'],
    })
  );

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // Must stay ahead of express.json() so Ollama's streamed bodies pass through. It is
  // token-gated as well: an open proxy would let anyone who can reach the port pull or
  // delete models through the local daemon.
  app.use(
    '/api/ollama',
    requireHubToken,
    createProxyMiddleware({
      target: ollamaTarget,
      changeOrigin: true,
      pathRewrite: {
        '^/api/ollama': '', // remove base path
      },
      on: {
        error: (err: Error, req: express.Request, res: express.Response) => {
          // Ensure we send back a JSON response rather than letting Vite serve index.html
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({ error: 'Ollama is not running or accessible', details: err.message })
          );
        },
      },
    })
  );

  app.use(express.json({ limit: '2mb' }));

  app.get('/heartbeat', (req, res) => {
    res.json({ status: 'alive', service: 'offline-hub' });
  });

  app.post('/api/setup-mcp-github', requireHubToken, async (req, res) => {
    if (!githubTools) {
      return res
        .status(503)
        .json({ status: 'error', message: 'GitHub MCP is not configured on this server.' });
    }

    try {
      const { token } = req.body ?? {};
      if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{16,255}$/.test(token)) {
        return res.status(400).json({ status: 'error', message: 'A GitHub token is required' });
      }

      const loaded = await githubTools.load(token);
      if (loaded.length > 0) {
        githubTools.set(loaded);
        return res.json({
          status: 'success',
          message: `Connected to GitHub MCP. Loaded ${loaded.length} tools.`,
        });
      }

      // The previous account's client is closed by now; drop its tools too.
      githubTools.set([]);
      return res.status(502).json({ status: 'error', message: 'Failed to load GitHub tools.' });
    } catch (err) {
      console.error(err);
      res.status(500).json({ status: 'error', message: (err as Error).message });
    }
  });

  // Parse the ~137 vendored agency markdown files once per process instead of on every
  // request. Edits to agency-agents-repo/ take effect after restarting the hub.
  let agencyAgentsCache: unknown[] | null = null;

  app.get('/api/agency-agents', requireHubToken, (req, res) => {
    try {
      if (agencyAgentsCache) {
        return res.json({ status: 'success', agents: agencyAgentsCache });
      }

      const repoPath = agencyAgentsDir;
      if (!fs.existsSync(repoPath)) {
        return res
          .status(404)
          .json({ status: 'error', message: 'The agency agents folder is missing on the hub.' });
      }

      const agents: unknown[] = [];
      const categories = fs.readdirSync(repoPath).filter((d) => {
        const fullPath = path.join(repoPath, d);
        return fs.statSync(fullPath).isDirectory() && !d.startsWith('.');
      });

      categories.forEach((category) => {
        const catPath = path.join(repoPath, category);
        const files = fs.readdirSync(catPath).filter((f) => f.endsWith('.md'));
        files.forEach((file) => {
          const filePath = path.join(catPath, file);
          const content = fs.readFileSync(filePath, 'utf-8');
          try {
            const parsed = matter(content);
            if (parsed.data.name) {
              agents.push({
                id: `${category}-${file.replace('.md', '')}`,
                category,
                name: parsed.data.name,
                description: parsed.data.description || '',
                content: parsed.content || '',
              });
            }
          } catch (e) {
            console.warn('Failed to parse ' + filePath, e);
          }
        });
      });

      agencyAgentsCache = agents;
      res.json({ status: 'success', agents });
    } catch (err) {
      console.error(err);
      res.status(500).json({ status: 'error', message: (err as Error).message });
    }
  });

  app.post('/api/agent-bridge/communicate', requireHubToken, (req, res) => {
    try {
      const { sourceAgentId, targetAgentId, payload } = req.body ?? {};

      const sourceName = typeof sourceAgentId === 'string' ? sourceAgentId : 'unknown_source';
      const targetName = typeof targetAgentId === 'string' ? targetAgentId : 'unknown_target';

      // Strip human convenience names and generate binary sequence / metadata to avoid identity drift
      const sourceAliasMetadata = Buffer.from(sourceName).toString('base64');
      const targetAliasMetadata = Buffer.from(targetName).toString('base64');
      const timestampMetadata = Date.now().toString(16);

      const identityHash = `seq_${sourceAliasMetadata}_to_${targetAliasMetadata}_${timestampMetadata}`;

      // Plain text replacement: a RegExp built from a user-supplied agent name either
      // throws (unbalanced bracket) or matches far more than the literal name.
      const sanitizedPayload =
        typeof payload === 'string'
          ? payload.split(sourceName).join('[SND_SEQ]').split(targetName).join('[RCV_SEQ]')
          : payload;

      res.json({
        status: 'success',
        trace_id: identityHash,
        metadata: {
          source_seq: sourceAliasMetadata,
          target_seq: targetAliasMetadata,
          drift_prevention_active: true,
        },
        payload: sanitizedPayload,
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: (err as Error).message });
    }
  });

  app.post('/query_project', requireHubToken, async (req, res) => {
    // We repurpose query_project as our central MCP tool dispatcher
    const { project_name, tool_name, tool_params_json } = req.body ?? {};

    if (typeof tool_name !== 'string' || tool_name.length === 0) {
      return res.status(400).json({ status: 'error', data: 'tool_name is required' });
    }

    console.log(`Received query for project ${project_name} using tool ${tool_name}`);

    try {
      const allMcpTools = [...tools, ...(githubTools?.get() ?? [])];
      const toolToRun = allMcpTools.find((t) => t.name === tool_name);
      if (!toolToRun) {
        return res.status(404).json({
          status: 'error',
          data: `Tool '${tool_name}' not found in MCP registry. Available tools: ${allMcpTools.map((t) => t.name).join(', ')}`,
        });
      }

      if (!isToolExposed(tool_name)) {
        return res.status(403).json({
          status: 'error',
          data: `Tool '${tool_name}' can execute code and is disabled. Start the hub with HUB_ENABLE_EXEC_TOOLS=1 to allow it.`,
        });
      }

      const parsedParams = parseToolParams(tool_params_json);
      if (!parsedParams.ok) {
        return res.status(400).json({ status: 'error', data: parsedParams.error });
      }

      const validated = validateToolParams(toolToRun.inputSchema, parsedParams.value);
      if (!validated.ok) {
        return res.status(400).json({
          status: 'error',
          data: `Invalid parameters for '${tool_name}': ${validated.error}`,
        });
      }

      const access = checkToolAccess(tool_name, validated.value, pathRoots);
      if (!access.ok) {
        return res.status(access.status ?? 403).json({ status: 'error', data: access.error });
      }

      const result = await toolToRun.handler(access.value);

      // Most tools report failure in their result instead of throwing.
      const reported = toolResultError(result);
      if (reported !== null) {
        return res.status(422).json({ status: 'error', data: reported, result });
      }

      res.json({ status: 'success', mocked: false, data: result });
    } catch (err) {
      console.error('Tool execution failed:', err);
      res
        .status(500)
        .json({ status: 'error', data: (err as Error).message || 'Unknown tool execution error' });
    }
  });

  return app;
}
