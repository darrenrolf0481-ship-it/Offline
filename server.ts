import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import express from 'express';
import { createServer as createViteServer } from 'vite';

import { createHubApp, type GithubToolSource, type HubTool } from './lib/app';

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
import { takeEnvSecrets } from './lib/tool-paths';

/**
 * Sentinel hub bootstrap.
 *
 * Security model:
 *  - Binds to loopback unless HUB_HOST says otherwise.
 *  - The Host header must be localhost, an IP literal or listed in ALLOWED_HOSTS, in
 *    dev and production alike, so a DNS-rebound hostname cannot load the page and read
 *    the token.
 *  - CORS only answers configured origins, so another website cannot drive the hub.
 *  - Every mutating route, and the Ollama proxy, requires the X-Hub-Token header; the
 *    token is generated at boot and injected into the served HTML (never into source
 *    or the bundle).
 *  - Code-execution tools stay unregistered from the HTTP dispatcher unless
 *    HUB_ENABLE_EXEC_TOOLS=1 is set explicitly.
 *
 * Routes live in `lib/app.ts`; this file only reads the environment, wires the tool
 * registry and serves the client.
 */

const PORT = Number(process.env.PORT || 3005);
const HOST = process.env.HUB_HOST || '127.0.0.1';

// Take the hub's own secrets out of process.env: the vendored tools and every child
// process they spawn inherit it, and nothing there needs these.
const SECRETS = takeEnvSecrets(['HUB_TOKEN', 'GITHUB_PERSONAL_ACCESS_TOKEN']);
const HUB_TOKEN_FROM_ENV = Boolean(SECRETS.HUB_TOKEN);
const HUB_TOKEN = SECRETS.HUB_TOKEN || crypto.randomBytes(24).toString('hex');

// Must match the roots the vendored tools compute at import time.
const PATH_ROOTS = {
  workspace: process.env.WORKSPACE_PATH || process.cwd(),
  rag: process.env.RAG_DOCS_PATH || undefined,
};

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

// The vendored tools type their params per tool; every dispatch validates them against
// the tool's own schema first, so the dispatcher only needs the structural shape.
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
] as unknown as HubTool[];

let githubTools: HubTool[] = [];

const githubToolSource: GithubToolSource = {
  load: async (token) => (await loadGithubMcpTools(token)) as unknown as HubTool[],
  set: (tools) => {
    githubTools = tools;
  },
  get: () => githubTools,
};

// Optionally pre-load if a token exists in env (otherwise the adapter just logs a failure).
if (SECRETS.GITHUB_PERSONAL_ACCESS_TOKEN) {
  loadGithubMcpTools(SECRETS.GITHUB_PERSONAL_ACCESS_TOKEN)
    .then((tools) => {
      if (tools.length > 0) {
        console.log(`Loaded ${tools.length} GitHub MCP Tools.`);
        githubTools = tools as unknown as HubTool[];
      }
    })
    .catch(() => {});
}

async function startServer() {
  const app = createHubApp({
    hubToken: HUB_TOKEN,
    allowedOrigins: ALLOWED_ORIGINS,
    ollamaTarget: allowLoopbackOllamaTarget(),
    allowedHosts: ALLOWED_HOSTS,
    tools: baseMcpTools,
    githubTools: githubToolSource,
    pathRoots: PATH_ROOTS,
  });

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
    if (!HUB_TOKEN_FROM_ENV) {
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
