# Offline Hub

A local-first control hub: notes, a virtual workspace, a JS sandbox, agent runs and a chat
assistant — all driven by a model running on your own machine through [Ollama](https://ollama.com).
Nothing leaves the host unless you explicitly import from GitHub or connect the GitHub MCP server.

## Architecture

| Layer                                                                     | What it is                                                                                                                               |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `index.tsx`                                                               | Shell only: layout, sidebar, header, wiring of panels and modals (~460 lines)                                                            |
| `src/state/*-store.tsx`                                                   | One context per domain (`ui`, `llm`, `notes`, `sentinel`, `chat`, `workspace`, `agents`, `sandbox`); `hub-store.tsx` only composes them  |
| `src/features/*/`                                                         | One component per tab and per modal (dashboard, assistant, agents, notes, sandbox, sentinel, workspace, settings, models, github import) |
| `src/components/`                                                         | Shared presentational pieces, including the lazy-loaded Sentinel chart                                                                   |
| `server.ts`                                                               | Express 5 hub: serves the SPA, proxies Ollama, dispatches MCP tools, reads `agency-agents-repo`                                          |
| `lib/`                                                                    | Storage (IndexedDB), Phi calculation, hashing, hub client, streaming chat, tool policy                                                   |
| `vibe-coding-repo/`                                                       | Vendored MCP tool registry that `server.ts` registers (filesystem, shell, git, rag, …)                                                   |
| `serena-repo/`, `my-SuperAGI/`, `github-mcp-repo/`, `agency-agents-repo/` | Vendored sources — see [VENDORED.md](VENDORED.md)                                                                                        |

`index.tsx` mounts a `HubProvider` that nests the domain providers. Every feature component reads
only its own slice (`const { … } = useNotes()`, `useChat()`, `useWorkspace()`, …), so a change in one
slice re-renders only that slice's consumers instead of the whole hub, and the shell holds no
business logic.

Requests to the model go to `/api/ollama`, which the Express server proxies to
`http://localhost:11434` — no browser CORS setup and no `OLLAMA_ORIGINS` flag required.

## Quick start

**Prerequisites:** Node.js 22+, and Ollama running locally with at least one model pulled
(`ollama pull llama3`).

```bash
npm ci
npm run dev      # http://127.0.0.1:3005
```

For a production build: `npm run build && npm start`.

## Scripts

| Command          | Description                                   |
| ---------------- | --------------------------------------------- |
| `npm run dev`    | Express + Vite middleware (hot reload)        |
| `npm run build`  | Vite client build + bundled `dist/server.cjs` |
| `npm start`      | Run the built server                          |
| `npm run lint`   | `tsc --noEmit` then ESLint (flat config)      |
| `npm test`       | Vitest unit tests                             |
| `npm run format` | Prettier                                      |

## Security model

The hub can execute local tools, so it is locked down by default:

- **Loopback only.** The server binds `127.0.0.1`. Set `HUB_HOST=0.0.0.0` deliberately if you need
  LAN access — and read the warning it prints.
- **Hub token.** Every mutating API route requires an `X-Hub-Token` header. The token is generated at
  boot (`HUB_TOKEN` to pin it) and injected into the served HTML at runtime; it is never in source or
  in the client bundle.
- **CORS allow-list.** Only `http://localhost:3005` / `http://127.0.0.1:3005` by default
  (`HUB_ALLOWED_ORIGINS` to override), so other websites cannot drive the hub.
- **Code execution is opt-in.** `shell`, `git`, `nodejs`, `python`, `terraform`, `kubectl`,
  `automation`, `testing` and `diagnostics` are refused by `/query_project` unless the server is
  started with `HUB_ENABLE_EXEC_TOOLS=1`.
- **Schema validation.** Tool parameters are parsed as JSON and validated against each tool's own
  zod schema before the handler runs.

| Variable                | Default                  | Purpose                                                                                                     |
| ----------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `PORT`                  | `3005`                   | Listening port                                                                                              |
| `HUB_HOST`              | `127.0.0.1`              | Bind address                                                                                                |
| `HUB_TOKEN`             | random per boot          | API token                                                                                                   |
| `HUB_ALLOWED_ORIGINS`   | loopback origins         | Comma-separated CORS allow-list                                                                             |
| `ALLOWED_HOSTS`         | —                        | Extra hostnames allowed in the Host header (localhost and IPs always are; `.example.com` allows subdomains) |
| `HUB_ENABLE_EXEC_TOOLS` | off                      | `1` exposes code-execution tools                                                                            |
| `OLLAMA_HOST`           | `http://localhost:11434` | Upstream for `/api/ollama` (loopback only)                                                                  |
| `WORKSPACE_PATH`        | `process.cwd()`          | Root the filesystem tool is confined to                                                                     |

## Notes

- Notes, projects, files, folders, git state, tasks, agents, runs and chat sessions persist in
  **IndexedDB** (with a guarded `localStorage` fallback); the LLM config stays in `localStorage`.
- The JS sandbox (`new Function`) runs in the page context. It is a scratchpad, not a security
  boundary — do not paste code you do not trust.
- `mcp-github-adapter.ts` spawns `npx -y @modelcontextprotocol/server-github`, which fetches the
  package from npm on first use. That is the one networked path in the server.

See [AGENTS.md](AGENTS.md) for the engineering rules this repo follows and [VENDORED.md](VENDORED.md)
for the third-party trees committed here.
