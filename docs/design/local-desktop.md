# Local models and desktop distribution

## Goal and scope

Tenon is a local workspace for an author's copyrighted material. Ship an application that runs without a separately installed Node.js, defaults to a local model service, and allows different models for different stages and roles. Keep English project documentation as the default with a Chinese README.

The workflow comes from the author's real-world **AI长篇网络小说创作委员会** practice. Its system overview and committee invocation guide distinguish planning, drafting, review, and state updates. They are design references, not runtime dependencies or files to copy into the asset library. Novel prose is outside the development review scope.

This change does not replace the workflow, bypass hard gates, change prompt content, enable automatic writes in manual mode, bundle model weights, or choose an open-source license.

## Verified starting point

- `src/lib/ai/provider.ts` supports Ollama, two CLI backends, and Anthropic API, but `currentProvider()` and `currentModel()` are global. Ollama discovery uses a three-second abort timeout; chat generation currently has no independent deadline.
- `src/app/api/ai/route.ts` handles stage actions, chapter roles, and the architect. `src/app/api/interview/route.ts` handles the opening interview. `src/lib/ai/autopilot.ts` independently calls each chapter role. All three paths must use the same routing rules and record the model that actually ran.
- `src/lib/ai/prompts.ts` calls the drafting role `主笔作者`, while the chapter request uses `写手`; routing must normalize that alias. Prompt previews must report the same target as execution.
- The existing AI and interview endpoints declare a 900-second budget. The desktop server has no hosting platform to enforce that declaration; generation needs an actual abort deadline covering dispatch, retries, and stream reads.
- `src/lib/db.ts` reads `src/lib/schema.sql` relative to the working directory. `scripts/seed.mjs` reads repository-owned assets and only replaces the two asset tables. Exports currently default to `export/` under the working directory.
- Export cleanup uses recursive removal. The existing title sanitizer allows `..`; under the desktop's user-data export root that would select the parent data directory. Resolve and validate a single child directory before cleanup, including Windows trailing-dot/space and reserved-device handling. Test this without opening book data.
- Next.js and better-sqlite3 require a Node runtime. SQLite is a native module and must match the Electron runtime ABI. An installer must contain built application code and assets, and exclude local databases, environment files, exports, and logs.

## Chosen implementation

### Model routing

Store a versioned routing document in the existing `settings` table; no schema change. Resolve each call in this order: explicit request override, stage-and-role rule, stage rule, role rule, global default. A rule selects both a backend and a model. Empty or malformed targets are rejected; an unavailable local backend produces an error and never switches to a cloud backend.

Ollama can forward a loopback request to a cloud model. Its upstream API types expose `remote_host` and `remote_model` in model information and listings. In local-only mode, inspect the selected model before sending the prompt and reject remote models, including aliases; do not infer locality from a tag name. This adds one sequential local metadata request per generation. Reuse the existing three-second discovery budget within the overall 900-second call deadline; connection, pool waits, body reads, and validation failure all remain bounded. Unavailable or invalid metadata stops execution before the prompt is sent. Sources: [Ollama cloud documentation](https://docs.ollama.com/cloud), [upstream API types](https://github.com/ollama/ollama/blob/main/api/types.go).

New installations default to Ollama. Preserve explicitly saved global backend/model settings. Use one role catalogue and chapter-to-stage mapping for the UI, manual calls, interview, and autonomous calls. Audit records and streamed metadata use the resolved target, including failures.

CLI work directories must be private and unique to a server process. Use unique output filenames and cleanup on failure as well as success. Bound CLI availability checks by the existing three-second discovery budget so an optional CLI cannot hold the Settings page indefinitely.

Apply the existing 900-second endpoint budget as a real, configurable per-call deadline, with cancellation propagated to HTTP streams and CLI children. The Anthropic SDK's retry backoff uses a sleep that does not observe the request signal; race completion against the deadline so the caller does not remain blocked in that sleep. Its next request checks the already-aborted signal. Ignore late stream callbacks, and force a CLI child to stop after a one-second termination grace period. Keep `cliEnv()` on every CLI spawn. Enforce the autonomous endpoint's existing one-hour overall budget as well. This bounds the calls without guessing new shared connection or retry settings.

### Desktop application

Use Electron with a sandboxed renderer and a local Next.js standalone server in a utility process. This retains the existing server actions, SQLite repository, and streaming APIs. A Tauri shell would still need a separate Node sidecar and native-module distribution; it adds another runtime boundary without removing the current backend.

Bundle the complete standalone server as `resources/server`, separate from the main-process ASAR. The application dependency collector can omit nested `node_modules` and replace the server binding with the developer's Node binding: startup checks detected ABI 147 where Electron required ABI 149. Copy the already-filtered server with an explicit `afterPack` hook, assert that the rebuilt binding exists, and smoke-test a copy outside the checkout. The staged binding is independently load-tested with Electron; a successful rebuild is not sufficient evidence that it reached the installer.

Bind the internal server to `127.0.0.1` on an available port. Keep the database, exports, and runtime logs under the OS application-data directory. Initialize bundled assets before starting the server, with an explicit completion marker; asset refreshes remain separate from project data. Restrict window navigation to the internal origin, and open approved HTTP/HTTPS links in the system browser. Stop the utility process when the application quits.

Package macOS DMG, Windows NSIS, and Linux AppImage artifacts on their respective build hosts. Support Apple Silicon and Intel macOS builds. Rebuild better-sqlite3 for the selected Electron version and architecture in the staged server directory, leaving the developer's Node module intact. Code signing and public release publication require actual signing credentials and a license decision; artifact generation can proceed independently.

Ollama is a separate local model service. The application lists downloaded models and provides an explicit model download action. It does not silently download weights or infer that a named model is best for a role. Users choose models according to their hardware and their own evaluation.

## Validation and rollback

Test routing precedence, aliases, legacy settings, invalid configurations, and the absence of cloud fallback. Exercise manual calls, interview, and autonomous calls with controlled local responses, never real novel data. Verify deadline cancellation and metadata/audit target consistency.

Run TypeScript checks, regression tests, asset initialization in an isolated database, and a production build. Check the packaged application starts, serves pages, writes only to the test application-data directory, and shuts down its server. Inspect artifact contents for excluded private files. Treat macOS, Windows, and Linux builds separately; a local build does not establish that the other installers work.

Rollback objects are the model-routing files and callers, settings UI, desktop sources, build scripts/workflows, `next.config.ts`, and package manifests. Existing global model settings remain usable by the previous version; it ignores the new routing setting. Desktop data must remain outside the installation directory so replacing or removing the application does not delete a book.

## License update

Tenon subsequently adopted `AGPL-3.0-only` (`LICENSE`, `NOTICE`, `Copyright (C) 2026 heyudev`). Public release publication still requires signing credentials and per-platform installer validation.
