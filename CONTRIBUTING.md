# Contributing

[English](CONTRIBUTING.md) | [简体中文](CONTRIBUTING.zh-CN.md)

Contributions to Tenon's writing workflow, local model support, desktop distribution, tests, and documentation are welcome. Describe a substantial feature or data-model change in an issue before implementing it.

## Development and verification

Use Node.js 22.12 or newer. CI uses the Node.js 22 version selected by `.nvmrc`.

```bash
npm ci
npm run seed
npm run dev
```

Use a separate development database. Never commit real books, exported chapters, database backups, environment files, API keys, or private paths.

```bash
npm test
npm run typecheck
npm run build
```

Stop the development server before building; both commands use `.next`. `seed` replaces only the methodology/resource asset tables. Functional changes need meaningful regression coverage; successful type checks and builds do not prove a writing-quality judgment.

## Workflow boundaries

The [repository conventions](CLAUDE.md) apply to human and AI-assisted changes:

- Development reviews stay at the outline, summary, character, ledger, gate, and data layers. Do not inspect or quote an author's chapter prose. Runtime writing/review roles process prose according to their features.
- Manual AI results require acceptance. Preserve autonomous writing's explicit opt-in, preflight, chapter gates, and `auto/` audit records.
- Hard gates cannot be bypassed. Layer L3 uses recent summaries, not earlier chapter prose.
- Keep `cliEnv()` for CLI children. The default local-only policy must not silently fall back to a cloud backend.
- Resolve stage/role models consistently in previews, manual calls, interviews, and autonomous calls. Failure audit entries must name the attempted model.
- Importers leave unknown fields empty and report them; prose import stays opt-in.
- Runtime assets are repository-owned. Do not add a dependency on private note directories or copy whole external documents into the methodology cards.
- Keep the existing Chinese code comments and the "Song-edition book × console" visual conventions. Public project documentation defaults to English, with a Chinese version.

Before changing shared entry points, remote calls, persistent state, asynchronous jobs, or compatibility, record the goal, actual callers, current code/configuration evidence, alternatives, selected approach, validation, and rollback objects in an issue, PR, or existing design record. For remote calls, check ordering, connection/read/pool waits, retries, and the overall deadline.

## Desktop builds

```bash
npm run desktop:build
npm run desktop:smoke
```

Build on the target operating system and architecture. The build stages a Next.js standalone server, rebuilds SQLite for Electron without modifying the developer's binding, preserves dependency license files, and excludes private data. The smoke script copies the packaged application outside the checkout and uses an isolated user-data directory.

The [desktop workflow](.github/workflows/desktop.yml) targets Apple Silicon/Intel macOS, Windows x64, and Linux x64. A successful build on one platform does not validate the other installers. Model weights are not part of the application artifacts.

Signing is opt-in. Do not automatically use a developer's personal keychain identity. A trusted public macOS distribution needs the maintainer's signing/notarization setup; Windows signing also needs appropriate credentials. Never put these credentials in the repository. Version tags create draft releases; review the license, artifacts, and validation before publishing.

## Dependency maintenance

Next.js stays on 15.x, with a minimum version of 15.5.29 to include upstream fixes for [Windows RCE](https://github.com/vercel/next.js/security/advisories/GHSA-p293-qw3h-jr36), [cache poisoning](https://github.com/vercel/next.js/security/advisories/GHSA-4jqv-mc3x-m676), [Image Optimization SVG RCE](https://github.com/advisories/GHSA-2464-fhr4-w9xw), [Server Actions DoS](https://github.com/advisories/GHSA-p3m5-59mp-jv5r), [SVG rejection bypass](https://github.com/advisories/GHSA-7qx7-33qx-rqx2), [Edge runtime cookie exposure](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2), and [self-hosted response injection](https://github.com/advisories/GHSA-pc58-hwjq-p385).

Next.js 15.5.29 still pins PostCSS 8.4.31. The targeted `next.postcss` override uses `^8.5.29` to include the [source-map disclosure fix](https://github.com/postcss/postcss/security/advisories/GHSA-fxqj-rqcc-2cmp). Remove it only after confirming the Next.js dependency itself includes the fix and rerunning the relevant checks.

Run `npm audit --omit=dev` after dependency changes. Audit covers known npm advisories; it does not establish writing quality, verify real model calls, or replace installer startup checks. Restore package manifests and the lockfile together when rolling back.

## Issues and pull requests

Explain the concrete trigger, previous/resulting behavior, scope, validation commands/results, and anything unverified. Keep unrelated refactors and formatting changes out of a focused PR. Use synthetic minimal reproductions rather than an author's manuscript. Report security vulnerabilities according to [SECURITY](SECURITY.md).

## Contribution licensing

Tenon is licensed under [AGPL-3.0-only](LICENSE) (`Copyright (C) 2026 heyudev`). By submitting a pull request or patch, you confirm that you have the right to contribute your changes and grant the copyright holder (`heyudev`) a perpetual, irrevocable, worldwide, royalty-free license to distribute and relicense your contribution under AGPL-3.0-only as well as under alternative open-source or commercial licenses.
