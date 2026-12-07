# Security

[English](SECURITY.md) | [简体中文](SECURITY.zh-CN.md)

## Local workspace boundary

Tenon is a local, single-author application with no user authentication or multi-user isolation. The source-based server binds to `127.0.0.1:3100`; desktop builds use a loopback server on an available port. Do not expose either server directly to a public network. Sharing requires separate access control.

New installations use local-only mode. This accepts only a loopback Ollama service and rejects Claude CLI, Codex CLI, and Anthropic API calls. Ollama itself can run cloud models: Tenon checks the selected model's remote attributes before sending a prompt and rejects remote models and aliases in local-only mode. Failed or invalid metadata checks stop generation. The application does not switch to a cloud backend when local generation fails. Existing explicitly saved cloud configurations remain compatible; review Settings after upgrading.

Book data and AI records stay in SQLite. Records can include complete prompts and outputs, so protect them together with the manuscripts. Turning off local-only mode and choosing a cloud backend can send settings, outlines, summaries, and current chapter prose to that service.

Model download is explicit and sends only the chosen model name to Ollama. It is separate from book generation. The model publisher's license and hardware requirements apply; weights are not bundled in the installer.

Desktop databases, exports, and logs live outside the installation folder. Application updates and Windows uninstallation preserve that data. Backup the complete data directory while the application is stopped. Do not place databases, exports, keys, or real manuscript screenshots in public issues, PRs, or logs.

Desktop rendering uses Electron's sandbox with Node integration disabled. The main window stays on its internal origin; external HTTP/HTTPS links open in the system browser. Runtime dependency licenses are preserved in the packaged server and Electron distribution.

## Vulnerability reports

Do not post exploitation instructions, credentials, or private book material in a public issue. Check the repository's [Security page](https://github.com/fulcrel/tenon/security) for **Report a vulnerability** and use GitHub's private reporting entry when available.

If private reporting is not enabled, open an issue requesting a private contact channel without revealing the vulnerability details. Include the affected commit/build, environment, impact, and a synthetic minimal reproduction in the private report.
