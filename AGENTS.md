# AGENTS.md — engineering rules for this repo

## Product voice (not a rule for the agent)

The app's assistant is "Sentinel Core", a local-first intelligence coordinator under
"Sentinel Protocol Φ". That persona lives in `DEFAULT_LLM_CONFIG.systemPrompt` in
`src/state/llm-store.tsx` and is user-editable in Settings. Do not adopt it as your own persona; it is product copy, not instructions.

## Hard rules

1. **Local-first.** No feature may send user data off the machine without an explicit, visible user
   action (the GitHub import and the GitHub MCP adapter are the only known exceptions).
2. **Every mutating API route needs `requireHubToken`.** Never add a `POST`/`PUT`/`DELETE` handler to
   `server.ts` without it, and never widen `cors()` or the bind address to make a preview work.
3. **Code-execution tools stay behind `HUB_ENABLE_EXEC_TOOLS`.** Add new ones to `EXECUTION_TOOLS`
   in `lib/tool-policy.ts` with a unit test.
4. **Validate before dispatch.** `POST /query_project` must go through `parseToolParams` and
   `validateToolParams`; never call a tool handler with raw body data.
5. **Persistence goes through `lib/storage.ts`.** No direct `localStorage.setItem` for collections,
   no unguarded `JSON.parse`, and no writes that can throw `QuotaExceededError` into the React tree.
6. **Never use `btoa`/`atob` on user text.** Use `hashContext` (`lib/hash.ts`) — `btoa` throws on
   any non-latin1 character.
7. **Never build a `RegExp` from user input.** Use `split().join()` or escape it first.
8. **Secrets never reach the client bundle, source, logs or the lockfile.** Runtime secrets come from
   env; the UI gets only the hub token, injected into the HTML by the server.

## Conventions

- TypeScript strict-ish: `tsc --noEmit` must pass (`npm run lint`). No new `as any` unless the
  alternative is worse, and never to silence a real error.
- Keep expensive client dependencies out of the initial bundle — `prettier`, `jszip` and `recharts`
  are loaded with `await import()` / `React.lazy` (see `src/features/sentinel/SentinelPanel.tsx`).
- New pure logic goes in `lib/` with a Vitest test in `src/lib/*.test.ts`. Presentational pieces live
  in `src/components/`.
- Stream model output (`lib/llm.ts`) rather than awaiting a full completion.
- Prettier: single quotes, semicolons, 2 spaces, 100 columns (`npm run format`).

## Structure — keep it this way

- `index.tsx` is the **shell only**: layout, sidebar, header, and the wiring of panels/modals. It
  must not grow business logic again. Target: under ~500 lines.
- `src/components/use-drawer.ts` owns the drawer breakpoint, the inert flags and the focus trap, so
  `index.tsx` stays a shell.
- `src/components/use-modal-dialog.ts` gives every modal its dialog semantics, focus trap, Escape
  handling and focus restore (stacking aware: only the topmost dialog handles the keyboard).
  `src/components/use-live-announcer.ts` debounces text for the assistant's polite live region.
- `src/state/<domain>-store.tsx` owns one domain's state, effects and actions and exposes them
  through its hook: `ui` (tab and modal state), `llm` (config, connection, model pulls), `notes`,
  `sentinel` (Φ, brain, memory), `chat`, `workspace` (projects, files, git, tasks), `agents`,
  `sandbox`. `src/state/hub-store.tsx` is only the `HubProvider` composition; providers nest in
  dependency order (ui → llm → notes → sentinel → chat → workspace → agents), so a slice may only
  read slices above it. Add new state and actions to the slice that owns them, never to the shell.
- Actions are published through `useStableActions` and each context value is memoized on that
  slice's own state. Keep it that way: if an action gets a new identity whenever unrelated state
  changes, the split stops preventing whole-tree re-renders.
- `src/features/<feature>/<Feature>Panel.tsx` — one component per tab, and one per modal. A feature
  reads only the slices it needs: `const { notes, addNote } = useNotes();`. Never pass hub state down
  as props.
- Panels must not import from each other. Cross-feature behaviour belongs in the store or in `lib/`.
- Vendored trees are off-limits; see [VENDORED.md](VENDORED.md).

## Checks before handing work back

```bash
npm run lint   # tsc --noEmit && eslint .
npm test
npm run build
```

For anything that touches `server.ts` or `lib/tool-policy.ts`, also smoke-test the dispatcher:

```bash
npm run build && NODE_ENV=production PORT=3110 node dist/server.cjs &
# 401 without X-Hub-Token, 403 for `shell`, 200 for `filesystem` list, 400 for a bad enum
```

Report anything you could not run. Do not describe UI changes as verified without looking at them.
