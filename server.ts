import express from 'express';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { createProxyMiddleware } from 'http-proxy-middleware';
import matter from 'gray-matter';

// Import all tools from the cloned MCP repo
import { filesystemTools } from './vibe-coding-repo/src/tools/filesystem.js';
import { cliTools } from './vibe-coding-repo/src/tools/shell-consolidated.js';
import { gitTools } from './vibe-coding-repo/src/tools/git.js';
import { webTools } from './vibe-coding-repo/src/tools/web.js';
import { nodejsTools } from './vibe-coding-repo/src/tools/nodejs-consolidated.js';
import { pythonTools } from './vibe-coding-repo/src/tools/python-consolidated.js';
import { testTools } from './vibe-coding-repo/src/tools/testing.js';
import { automationTools } from './vibe-coding-repo/src/tools/automation.js';
import { diagnosticsTools } from './vibe-coding-repo/src/tools/diagnostics.js';
import { kubernetesTools } from './vibe-coding-repo/src/tools/kubectl-consolidated.js';
import { ragTools } from './vibe-coding-repo/src/tools/rag.js';
import { terraformTools } from './vibe-coding-repo/src/tools/terraform.js';
import { loadGithubMcpTools } from './mcp-github-adapter';
import { isToolExposed, parseToolParams, validateToolParams } from './lib/tool-policy';

/**
 * Sentinel hub server.
 *
 * Security model:
 *  - Binds to loopback unless HUB_HOST says otherwise.
 *  - CORS only answers configured origins, so another website cannot drive the hub.
 *  - Every mutating route requires the X-Hub-Token header; the token is generated
 *    at boot and injected into the served HTML (never into source or the bundle).
 *  - Code-execution tools stay unregistered from the HTTP dispatcher unless
 *    HUB_ENABLE_EXEC_TOOLS=1 is set explicitly.
 */

const PORT = Number(process.env.PORT || 3005);
const HOST = process.env.HUB_HOST || '127.0.0.1';

const HUB_TOKEN = process.env.HUB_TOKEN || crypto.randomBytes(24).toString('hex');

const parseList = (value?: string) =>
  (value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

const ALLOWED_HOSTS = parseList(process.env.ALLOWED_HOSTS);
const ALLOWED_ORIGINS = (() => {
  const configured = parseList(process.env.HUB_ALLOWED_ORIGINS);
  if (configured.length > 0) return configured;
  return [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];
})();

const runtimeScript = `<script>window.__HUB_TOKEN__=${JSON.stringify(HUB_TOKEN)};</script>`;
const injectRuntime = (html: string) => html.replace('<!--HUB_RUNTIME-->', runtimeScript);

let dynamicGithubTools: { name: string; handler: (args: unknown) => Promise<unknown> }[] = [];

// Optionally pre-load if a token exists in env (otherwise the adapter just logs a failure).
if (process.env.GITHUB_PERSONAL_ACCESS_TOKEN) {
  loadGithubMcpTools()
    .then((tools) => {
      if (tools.length > 0) {
        console.log(`Loaded ${tools.length} GitHub MCP Tools.`);
        dynamicGithubTools = tools;
      }
    })
    .catch(() => {});
}

const baseMcpTools = [
  ...terraformTools,
  ...filesystemTools,
  ...gitTools,
  ...nodejsTools,
  ...pythonTools,
  ...kubernetesTools,
  ...cliTools,
  ...webTools,
  ...testTools,
  ...diagnosticsTools,
  ...automationTools,
  ...ragTools,
];

const requireHubToken = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  const provided = req.get('x-hub-token') || '';
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(HUB_TOKEN);
  const valid =
    providedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(providedBuffer, expectedBuffer);

  if (!valid) {
    res.status(401).json({
      status: 'error',
      message: 'Missing or invalid hub token. Reload the hub UI to pick up a fresh token.',
    });
    return;
  }

  next();
};

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    cors({
      origin: (origin, callback) => {
        // Non-browser clients (curl, local scripts) send no Origin header.
        if (!origin) return callback(null, true);
        return callback(null, ALLOWED_ORIGINS.includes(origin));
      },
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'X-Hub-Token'],
    })
  );

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // Ollama bypass proxy - place this BEFORE express.json() so it streams data properly
  app.use(
    '/api/ollama',
    createProxyMiddleware({
      target: allowLoopbackOllamaTarget(),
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

  // === MIGRATED SERENA PYTHON MCP ROUTES ===

  app.get('/heartbeat', (req, res) => {
    res.json({ status: 'alive', message: 'Node.js proxy for Serena MCP', authRequired: true });
  });

  app.post('/api/setup-mcp-github', requireHubToken, async (req, res) => {
    try {
      const { token } = req.body ?? {};
      if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{16,255}$/.test(token)) {
        return res.status(400).json({ status: 'error', message: 'A GitHub token is required' });
      }

      const tools = await loadGithubMcpTools(token);
      if (tools.length > 0) {
        dynamicGithubTools = tools;
        return res.json({
          status: 'success',
          message: `Connected to GitHub MCP. Loaded ${tools.length} tools.`,
        });
      }

      return res.status(502).json({ status: 'error', message: 'Failed to load GitHub tools.' });
    } catch (err) {
      console.error(err);
      res.status(500).json({ status: 'error', message: (err as Error).message });
    }
  });

  app.get('/api/agency-agents', requireHubToken, (req, res) => {
    try {
      const repoPath = path.join(process.cwd(), 'agency-agents-repo');
      if (!fs.existsSync(repoPath)) {
        return res.json({ status: 'error', message: 'Repository not found' });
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
      const allMcpTools = [...baseMcpTools, ...dynamicGithubTools];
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

      const validated = validateToolParams(
        (toolToRun as { inputSchema?: unknown }).inputSchema,
        parsedParams.value
      );
      if (!validated.ok) {
        return res
          .status(400)
          .json({
            status: 'error',
            data: `Invalid parameters for '${tool_name}': ${validated.error}`,
          });
      }

      const result = await toolToRun.handler(validated.value);

      res.json({ status: 'success', mocked: false, data: result });
    } catch (err) {
      console.error('Tool execution failed:', err);
      res.json({ status: 'error', data: (err as Error).message || 'Unknown tool execution error' });
    }
  });

  // ==========================================

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: ALLOWED_HOSTS.length > 0 ? ALLOWED_HOSTS : undefined,
      },
      appType: 'spa',
      plugins: [
        {
          name: 'hub-runtime-token',
          transformIndexHtml(html: string) {
            return injectRuntime(html);
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const indexFile = path.join(distPath, 'index.html');
    const indexHtml = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : null;

    // `index: false` is required: otherwise static serves the raw index.html and the
    // runtime token injection below never runs.
    app.use(express.static(distPath, { index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || !indexHtml) return next();
      // The token changes every boot, so a cached document must never be reused.
      res.setHeader('Cache-Control', 'no-store');
      res.type('html').send(injectRuntime(indexHtml));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Sentinel hub listening on http://${HOST}:${PORT}`);
    if (!process.env.HUB_TOKEN) {
      console.log('Hub API token: generated for this process and injected into the UI.');
    }
    if (HOST !== '127.0.0.1' && HOST !== 'localhost' && HOST !== '::1') {
      console.warn(
        `WARNING: hub is bound to ${HOST}. The API token is your only access control — keep it private.`
      );
    }
  });
}

/** Only ever proxy to loopback; OLLAMA_HOST exists for a non-default local port. */
function allowLoopbackOllamaTarget(): string {
  const configured = process.env.OLLAMA_HOST;
  if (!configured) return 'http://localhost:11434';
  try {
    const url = new URL(configured);
    const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
    return local ? url.origin : 'http://localhost:11434';
  } catch {
    return 'http://localhost:11434';
  }
}

startServer();
