<h1 align="center">Tenon · 榫</h1>

<p align="center">
  <strong>A local-first desktop workspace for long-form fiction — 46-stage planning workflow, hard review gates, layered summary memory, and local Ollama AI.</strong>
</p>

<p align="center">
  <a href="https://github.com/fulcrel/tenon/actions/workflows/ci.yml"><img src="https://github.com/fulcrel/tenon/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-blue" alt="License: AGPL-3.0-only" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.12-brightgreen" alt="Node.js 22.12+" />
  <img src="https://img.shields.io/badge/local--first-Ollama%20%2B%20SQLite-d0503e" alt="Local-First: Ollama + SQLite" />
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="https://github.com/fulcrel/tenon/releases">Releases</a>
</p>

<p align="center">
  <img src="docs/assets/workspace-overview.png" alt="Tenon Workspace — 46-Stage Pipeline, Minimum-Viable Tenon Gates, and Truth Source Ledger (synthetic demo data)" width="100%" />
</p>

Tenon grew out of the author's real **AI长篇网络小说创作委员会** writing practice. Its role separation, persistent story state, review gates, and summary-based memory come from that workflow. The application keeps its own assets; it does not depend on the author's private notes or include their manuscripts.

The current interface and built-in writing prompts are in Chinese. Project documentation defaults to English, with Chinese versions alongside it.

## Local by default

Books, outlines, settings, and AI call records live in a local SQLite database. New installations use **Ollama** and enable **local-only mode**. This mode rejects cloud backends, non-loopback Ollama addresses, and Ollama cloud models, including aliases, by checking their remote properties before sending a prompt. An unavailable model produces an error rather than a cloud fallback.

Cloud backends remain optional: Claude CLI, Codex CLI, and Anthropic API. Enabling them requires explicitly turning off local-only mode. Calls may include settings, outlines, summaries, and the current chapter for review or revision. Choose them only when sending that material to the provider is intended.

<p align="center">
  <img src="docs/assets/settings-local-models.png" alt="Tenon Settings — Local-Only Privacy Guard and Ollama Backend Configuration" width="100%" />
</p>

## Desktop installation

Desktop packaging targets:

| Platform | Package | Architecture |
|---|---|---|
| macOS | DMG | Apple Silicon and Intel |
| Windows | NSIS installer | x64 |
| Linux | AppImage | x64 |

The first public installer release is not yet published. The intended download location is [GitHub Releases](https://github.com/fulcrel/tenon/releases). The desktop build workflow produces platform artifacts and creates a **draft** release for version tags; publication remains a maintainer action.

The application bundles its Node.js runtime and server, so end users do not need Node.js, npm, or a terminal to start Tenon. Install and start [Ollama](https://ollama.com/download) separately for local generation. Model weights are not bundled: choose a model appropriate for the machine and its license, then download it from Tenon's Settings page or through Ollama.

The desktop application keeps data in the OS application-data directory under `Tenon`, independently of the installation folder. Replacing the application preserves that data. Exports are stored in the same user-data area. Uninstalling the Windows application preserves application data.

## Models for stages and roles

Settings provides a global default plus rules for a stage, a role, or their combination. Resolution order:

1. An explicit override for the current call.
2. A stage-and-role rule.
3. A stage rule.
4. A role rule.
5. The global default.

Each rule chooses both a backend and a model. Planning, drafting, review, revision, and recording can use different local models. Tenon does not present an untested model ranking; suitability depends on the writing task and the available hardware.

The same rules apply to stage actions, the opening interview, chapter actions, and autonomous writing. Stream metadata and audit records identify the model actually used. A model not installed in Ollama does not trigger a replacement model.

## Writing workflow

Tenon contains 46 stages across author preparation, project planning, worldbuilding, characters, narration, structure, production, operation, completion, and recovery protocols. Platform, channel, and genre select the route; seven minimum requirements define when a book is ready for its first chapter.

- Build outlines, volumes, event lines, characters, resource systems, and a foreshadowing ledger.
- Apply 37 automatic checks alongside author-reviewed subjective gates.
- Use 55 methodology cards and 14 core resource references supplied with the application.
- Generate, review, revise, and record chapter state with separate roles.
- Assemble layered memory from persistent state and recent chapter summaries.

**Manual AI output requires an author acceptance action.** Explicitly enabled autonomous writing is the exception: it writes generated chapters, checks its preflight requirements and chapter gates, and records calls with an `auto/` role prefix. It does not bypass the hard gates.

The memory layer uses the previous three chapter summaries instead of rereading earlier prose. Review, revision, and reader roles can still receive the current chapter.

<p align="center">
  <img src="docs/assets/stage-console.png" alt="Tenon Stage Console — Concept Scorecard, Automatic and Manual Tenon Gates, and Role Actions (synthetic demo data)" width="100%" />
</p>

## Development

Use Node.js 22.12 or newer; [`.nvmrc`](.nvmrc) and CI select Node.js 22.

```bash
git clone https://github.com/fulcrel/tenon.git
cd tenon
npm ci
npm run seed
npm run dev
```

Open http://localhost:3100. The source-based application uses `data/tenon.db`. It has no user authentication and binds to `127.0.0.1`; do not expose it as a public service.

```bash
npm test
npm run typecheck
npm run build
npm start
```

Stop the development server before building: both use `.next`. `npm run seed` rebuilds the asset tables and does not replace project data.

Build a native desktop installer on the target OS:

```bash
npm run desktop:build
npm run desktop:smoke
```

Installers are written to `dist/`. Native SQLite is rebuilt inside the staged server, leaving the developer's Node binding intact. Smoke checks use synthetic, isolated application data and launch a copied application outside the checkout. See the [design record](docs/design/local-desktop.md) and [contribution guide](CONTRIBUTING.md).

## Configuration and existing projects

See [`.env.example`](.env.example). Model choices, routing rules, local-only mode, and the Ollama address can be saved in Settings. Environment variables configure initial defaults and advanced runtime options.

| Variable | Purpose |
|---|---|
| `TENON_AI_PROVIDER` | Initial backend; defaults to `ollama` |
| `ANTHROPIC_API_KEY` | Required only for Anthropic API |
| `TENON_OLLAMA_URL` | Initial Ollama address; defaults to `http://localhost:11434` |
| `TENON_OLLAMA_KEEPALIVE` | Model residency; defaults to `-1` |
| `TENON_AI_TIMEOUT_MS` | Per-call deadline; defaults to 900000 ms |
| `TENON_DB` | Database path for source-based execution |
| `TENON_EXPORT_DIR` | Export directory for source-based execution |

Next.js reads `.env.local`; the seed and import scripts read process environment variables. Pass the same `TENON_DB` when initializing, importing, and starting a source-based installation. Desktop database/export paths are managed by the application.

```bash
npm run import -- "<project directory>" --venue qidian --dry
npm run import -- "<project directory>" --venue qidian
```

The importer recognizes the Markdown conventions documented in [`scripts/import.mjs`](scripts/import.mjs). It defaults to outlines, chapter titles, summaries, character files, and foreshadowing; prose is imported only with an explicit `--with-body`. Unrecognized fields remain empty and are reported.

Exports are Markdown snapshots, not an editable replacement for the structured database. Stop the application before backing up the entire data directory, including any SQLite `-wal` and `-shm` files. Do not attach real books, databases, or credentials to public issues.

## Contribution and security

See [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md), and the repository's [engineering conventions](CLAUDE.md). Bugs and feature proposals can be submitted through [GitHub Issues](https://github.com/fulcrel/tenon/issues).

## License

Copyright (C) 2026 heyudev. Licensed under the [GNU Affero General Public License v3.0 only](LICENSE) (`AGPL-3.0-only`); see [NOTICE](NOTICE).

- **Your writing belongs to you**: novels, outlines, worldbuilding notes, and other creative works created or stored with Tenon remain 100% owned by their authors and are not subject to the AGPLv3 license of this software.
- **Commercial licensing**: for closed-source redistribution, commercial packaging, or proprietary hosted services outside AGPLv3, contact the copyright holder via [GitHub](https://github.com/fulcrel/tenon).
- Bundled dependency licenses remain preserved in the desktop server and Electron distribution.

## Related projects

- [fulcrel/mindskill](https://github.com/fulcrel/mindskill) — Auditable, testable persona compiler for AI agents (MIT).
