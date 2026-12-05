# ioffice-mcp

MCP server exposing iOffice workspace/facility management APIs to Claude. Uses stdio transport.

## Commands

```bash
npm run build            # tsc + mcp-utils-bundle → dist/index.js + dist/bundle.js
npm run skills:check     # generated SKILL.md sections are current (run after build)
npm test                 # Check formatting, typecheck (src + tests, tsconfig.test.json), then run tests with coverage (CI runs this; 100% thresholds enforced)
npm run test:watch       # Watch mode
npm run test:coverage    # Coverage report (100% thresholds enforced)
npm run dev              # node --env-file=.env dist/index.js (requires built dist)
```

Run locally (requires built dist):
```bash
IOFFICE_HOST=tenant.ioffice.com IOFFICE_TOKEN=xxx node dist/index.js
```

## Tool naming

All tools are prefixed `io_` (e.g. `io_list_buildings`, `io_create_reservation`, `io_checkin_visitor`).

## Architecture

```
src/
  index.ts          # MCP server entry — runMcp() from @chrischall/mcp-utils, registers all tool modules, stdio transport
  client.ts         # IOfficeClient (thin wrapper over createApiClient from @chrischall/mcp-utils) + re-exported buildQueryString/buildOptionalBody + local optionalBody helper
  view.ts           # the compact/full rungs + untrusted-data envelope every read answers in
  brief.ts          # view: "brief" for the two canonical reads (mcp-utils briefLine/briefNotes over iOffice's fields)
  version.ts        # VERSION (x-release-please-version)
  tools/
    _hints.ts       # _meta.mint context-group hints via mintMeta('work') (tests/hints.test.ts holds the intent table)
    buildings.ts    # io_{list,get,create,update,delete}_building
    floors.ts       # io_{list,get,create,update,delete}_floor
    spaces.ts       # io_{list,get,create,update,delete}_space
    users.ts        # io_{list,get,create,update,delete}_user
    reservations.ts # io_{list,get,create,update,delete,checkin,checkout}_reservation
    visitors.ts     # io_{list,get,create,update,checkin,checkout}_visitor
    maintenance.ts  # io_{list,get,create,update,accept,start,complete,archive}_maintenance_request
    mail.ts         # io_{list,get,create,deliver,return}_mail
    moves.ts        # io_{list,get,create,update,approve,cancel}_move
```

Each tool module exports a `register<Domain>Tools(server, client)` function that calls `server.registerTool(...)` with a zod input schema and a handler. `index.ts` constructs one `IOfficeClient` and hands it to `runMcp({ deps: client, tools: [...] })`, which passes it to every register call. Add new domains by mirroring this pattern (and add them to the `tools` array in `index.ts`).

## Environment

Create a `.env` file (never commit it) — `IOfficeClient` reads these at construction and throws if missing:

```
IOFFICE_HOST=your-tenant.ioffice.com

# Option 1: token auth (preferred) — sent as x-auth-token
IOFFICE_TOKEN=your-token

# Option 2: username/password — sent as x-auth-username / x-auth-password
IOFFICE_USERNAME=you@example.com
IOFFICE_PASSWORD=secret
```

`src/client.ts` calls `loadDotenvSafely()` (from `@chrischall/mcp-utils`) so the mcpb bundle still works when dotenv isn't packaged (mcpb injects creds via `mcp_config.env` from `manifest.json`). Env vars are read via `readEnvVar()` from the same package.

## Testing

Tests live in `tests/` (one file per tool module under `tests/tools/` + `client.test.ts` + `index.test.ts` + `version-sync.test.ts`). Run with `npm test`. No real API calls — `fetch` is mocked via `vi.stubGlobal`. `vitest.config.ts` is `defineFleetConfig({ coverage100: true })`: 100% line/branch/function/statement coverage on `src/**` (excluding `src/index.ts`). Failing coverage fails CI.

`version-sync.test.ts` is a CI invariant: every `// x-release-please-version` annotation in `src/` (`src/version.ts`) must match `package.json`'s `version` (`@chrischall/mcp-utils/test#versionSyncTest`). The contract suites come from the mcp-utils `/test` kit: `hints.test.ts` (`expectMintHintContract` + this repo's intent table), `annotations.test.ts` (`annotationProblems` + the per-tool table), `packaging.test.ts` (`checkPackaging` / `checkManifestRoster` / `checkReleaseFiles`) and `server-boot.test.ts` (`defineServerBootSuite`, which builds if `dist/` is missing). `tests/_registry.ts` lists every registrar once.

## Plugin / Marketplace / Registry

```
.claude-plugin/
  plugin.json       # Claude Code plugin manifest
  marketplace.json  # Claude Code marketplace catalog entry
manifest.json       # MCPB (Anthropic desktop bundle) manifest — declares tools[], user_config, entry_point
server.json         # MCP Registry submission (io.github.chrischall/ioffice-mcp)
.mcp.json           # MCP client config (npx -y ioffice-mcp — ships in the tarball, so no cwd-relative path)
skills/ioffice-mcp/
  SKILL.md          # Claude Code skill — teaches Claude when/how to use the tools
```

The MCPB entry point is `dist/bundle.js` (esbuild output), not `dist/index.js`. `npm run build` produces both. There is no `.mcpbignore`: the workflows `mcp-publish` action packs its allowlist (`manifest.json`, `package.json`, `dist/bundle.js`, `LICENSE`).

## Publishing and versioning

The `server.json` description limit, the version-carrying files and the rule
against hand-bumping versions are fleet-wide: see
[`chrischall/workflows` `docs/fleet-conventions.md`](https://github.com/chrischall/workflows/blob/main/docs/fleet-conventions.md).
Here the in-source version lives in `src/version.ts` (`version-sync.test.ts`
and `packaging.test.ts` check every version-bearing file). One local quirk:
`.claude-plugin/marketplace.json` → `plugins[].source.version` is not in
release-please's `extra-files` and lags at `1.1.0`.

### Release flow

Commits land on `main` via PR. release-please (`.github/workflows/release-please.yml`) opens or updates a `chore(main): release X.Y.Z` PR whenever Conventional-Commit messages (`feat:`, `fix:`, etc.) accumulate. Merging the release PR creates the tag and a GitHub Release; the `publish` job then packs `.mcpb` + `.skill`, publishes to npm with provenance, and pushes to the MCP Registry.

## Gotchas

- **ESM + NodeNext**: imports must use `.js` extensions even for `.ts` source files (e.g. `import { IOfficeClient } from './client.js'`).
- **HTTP behavior lives in `@chrischall/mcp-utils`**: `client.ts` delegates to `createApiClient`, which gives the fleet-standard one-shot 429 retry (2 s, then throws), 401 → fixed message via `onUnauthorized` (credentials never logged), 30 s timeout, and 204/empty-body → `undefined`. To change retry/timeout/error behavior, look at the `createApiClient({...})` options in `client.ts`, not a hand-rolled fetch wrapper.
- **API base**: all requests go to `https://<IOFFICE_HOST>/external/api/rest/v2`.
- **Build before run**: `dist/` must exist before `npm run dev` or running the server manually. `npm run build` runs `tsc` and then bundles `src/index.ts` with `mcp-utils-bundle` (esbuild) into `dist/bundle.js`.
- **Every write goes through the shared `confirmWrite` from `@chrischall/mcp-utils`** (re-exported by `src/tools/_confirm.ts`, which also holds the iOffice-specific `CONFIRM_RULE` / `CONFIRM_DESCRIPTION` / `CONFIRM_PREVIEW`): a new mutating tool takes `confirmToken: confirmTokenParam`, appends `CONFIRM_DESCRIPTION` to its description, and calls `confirmWrite(ctx, { tool, action, summary, account: undefined, request: { method, path, body }, target, preview: CONFIRM_PREVIEW, confirmToken })` before `client.request`, passing the exact body it will send (the token and the elicitation acceptance are bound to it). Behaviour on clients without elicitation is set by `MCP_CONFIRM_MODE` / `MCP_CONFIRM_TTL_SECONDS` / `MCP_CONFIRM_SECRET` (see README). Add the tool to the `WRITES` table in `tests/confirm.test.ts`.
- **stdio transport**: stdout is reserved for JSON-RPC. The startup banner is passed to `runMcp({ banner })` (which writes it to **stderr**), not `console.log`. Keep any logging off stdout.
- **dotenv is optional at runtime**: `client.ts` calls `loadDotenvSafely()` so the mcpb bundle (which externalizes `dotenv`) still works — credentials come from `process.env` in that path.
- **Plugin files**: `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` are for Claude Code plugin distribution — not part of the MCP runtime.

<!-- pr-workflow:v3 -->
## Pull requests & release notes

Fleet policy — Conventional-Commit PR titles, labels, the auto-review /
auto-merge ladder, auto-review follow-up issues, PR timing, and release PRs —
lives in `~/.claude/CLAUDE.md`. Don't restate it here; the copies drifted.

Shared technical conventions (publishing, bundling, versioning guards,
write-verification, transport archetypes, testing traps) live in
[`chrischall/workflows`](https://github.com/chrischall/workflows):
`docs/fleet-conventions.md`, plus `README.md` for the CI pipeline contract.

