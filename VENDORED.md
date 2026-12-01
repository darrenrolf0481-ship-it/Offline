# Vendored code

Five third-party trees are committed into this repository instead of being installed from a
package registry. They are **not** covered by `tsc`, ESLint, Prettier or the app's tests (see the
`ignore` lists in `tsconfig.json`, `eslint.config.js` and `.projscanrc`), so nothing here can catch
a regression inside them.

Do not refactor these trees in place. If one needs a change, make it upstream and re-vendor, or move
the needed code into `lib/` with a test. Update this file whenever a tree is refreshed.

| Directory             | Role                                                                                                                                                     | Upstream                                                                                                                                               | Verified from                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| `vibe-coding-repo/`   | **Runtime dependency.** `server.ts` imports 12 tool modules from `src/tools/` and registers them with the `/query_project` dispatcher.                   | Not recorded. `package.json` says `mcp-vibe-coding-tools@1.0.0`; its README points at the placeholder `github.com/yourusername/mcp-vibe-coding-tools`. | `package.json`, `README.md`   |
| `serena-repo/`        | Reference only — the Python MCP server whose routes `server.ts` stubs (`/heartbeat`, `/query_project` shape). Not executed.                              | `oraios/serena` (`pyproject.toml` → `serena-agent` 1.5.4.dev0)                                                                                         | `pyproject.toml`, `README.md` |
| `github-mcp-repo/`    | Reference only — the Go MCP server that `mcp-github-adapter.ts` spawns as `npx -y @modelcontextprotocol/server-github`. The Go tree itself is not built. | `github/github-mcp-server`                                                                                                                             | `go.mod` module path          |
| `agency-agents-repo/` | **Runtime data.** `GET /api/agency-agents` reads every `*.md` under `process.cwd()/agency-agents-repo` and parses its frontmatter.                       | `msitarzewski/agency-agents` per its README badge; the collection also references kimi-cli, qwen-code and agent-teams.                                 | `README.md`                   |
| `my-SuperAGI/`        | Reference only — upstream agent-platform patterns. Nothing imports it.                                                                                   | `TransformerOptimus/SuperAGI` per README links; `pyproject.toml` → `superagi` 0.0.1                                                                    | `pyproject.toml`              |

## Integrity pins

Every committed third-party tree is pinned by content hash, so changing a byte inside any of them
shows up in review and fails CI. `npm run vendor:hash` prints the current values;
`npm run vendor:check` (part of the CI workflow) fails when a tree no longer matches its pin.

| Tree                  | Upstream revision                      | Files | SHA-256                                                            |
| --------------------- | -------------------------------------- | ----- | ------------------------------------------------------------------ |
| `vibe-coding-repo/`   | Not recoverable: the tree was vendored | 50    | `4aee919e785823f8ad941f6e0c43fd461306bad9dc5149f307505506639117e6` |
| `agency-agents-repo/` | Not recoverable: the tree was vendored | 137   | `16722b6dfb741c9d7bf9a0010406a802f076fabd26e636268dfc5fc10654bffc` |
| `serena-repo/`        | Not recoverable (1.5.4.dev0)           | 271   | `c7e1a39c82913a8eacb0694dd767ff0dde599def700c5ae54eedda90fb2d5c23` |
| `github-mcp-repo/`    | Not recoverable (module path only)     | 137   | `afeb85405aa10ae5344f210dd6e1cc0d39f00ea48f9a6ad67d98967d02df4e6d` |
| `my-SuperAGI/`        | Not recoverable (0.0.1)                | 131   | `e309d9a9b865f7b20854ce08ffd1b6a355b70d01e8f91bf36afe58dadb6bbe05` |

`agency-agents-repo/` identifies its upstream as `msitarzewski/agency-agents` (README badge) and
`my-SuperAGI/` as `TransformerOptimus/SuperAGI` (README links); `serena-repo/` carries
`serena-agent` 1.5.4.dev0 and `github-mcp-repo/` the `github/github-mcp-server` module path.
`vibe-coding-repo/` names only `mcp-vibe-coding-tools@1.0.0`, with a placeholder README URL and no
repository field. None of the five trees carries a `.git` directory, so the upstream commit cannot
be asserted from what is committed here; the content hash is the authoritative pin. If the exact
upstream revision is still known, record it in the table and confirm the hash against that checkout.

<!-- vendor-integrity:start -->

```
vibe-coding-repo 4aee919e785823f8ad941f6e0c43fd461306bad9dc5149f307505506639117e6
agency-agents-repo 16722b6dfb741c9d7bf9a0010406a802f076fabd26e636268dfc5fc10654bffc
serena-repo c7e1a39c82913a8eacb0694dd767ff0dde599def700c5ae54eedda90fb2d5c23
github-mcp-repo afeb85405aa10ae5344f210dd6e1cc0d39f00ea48f9a6ad67d98967d02df4e6d
my-SuperAGI e309d9a9b865f7b20854ce08ffd1b6a355b70d01e8f91bf36afe58dadb6bbe05
```

<!-- vendor-integrity:end -->

## What `server.ts` actually loads

`vibe-coding-repo/src/tools/`: `filesystem`, `shell-consolidated`, `git`, `web`,
`nodejs-consolidated`, `python-consolidated`, `testing`, `automation`, `diagnostics`,
`kubectl-consolidated`, `rag`, `terraform`.

Two consequences worth remembering:

1. The runtime deps those modules need (`zod`, `glob`, `cheerio`, `simple-git`, `turndown`) are
   declared in the **root** `package.json`, which is why they look unused there. They are not.
2. `shell-consolidated.ts` executes arbitrary commands. It is reachable only through
   `/query_project`, which requires the hub token and refuses execution tools unless
   `HUB_ENABLE_EXEC_TOOLS=1`. See `lib/tool-policy.ts` and the security section of `README.md`.

## Refreshing a tree

1. Replace the directory wholesale; do not merge edits by hand.
2. Re-read the imports in `server.ts` — file names and export names there are the contract.
3. Run `npm run lint`, `npm test`, `npm run build`, and the `/query_project` smoke checks in
   `AGENTS.md`.
4. Update the table above with the upstream commit or version you vendored.
5. Run `npm run vendor:hash` and paste the new values into the integrity block, then
   `npm run vendor:check` to confirm the pin matches the tree.
