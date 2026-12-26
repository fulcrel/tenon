<h1 align="center">榫 · Tenon</h1>

<p align="center">
  <strong>本地长篇小说创作工作台 —— 46 环节规划流程、硬门禁判据、分层摘要记忆与默认本机 Ollama AI。</strong>
</p>

<p align="center">
  <a href="https://github.com/fulcrel/tenon/actions/workflows/ci.yml"><img src="https://github.com/fulcrel/tenon/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-blue" alt="License: AGPL-3.0-only" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.12-brightgreen" alt="Node.js 22.12+" />
  <img src="https://img.shields.io/badge/local--first-Ollama%20%2B%20SQLite-d0503e" alt="Local-First: Ollama + SQLite" />
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="https://github.com/fulcrel/tenon/releases">安装包下载</a>
</p>

<p align="center">
  <img src="docs/assets/workspace-overview.png" alt="榫 Tenon 项目工作台 —— 46 环节创作管线、最小可动笔集合与真相源总览（合成示例数据）" width="100%" />
</p>

整个项目的设计来源于作者真实使用的 **AI长篇网络小说创作委员会**。角色分工、状态记录、审校门禁和摘要记忆都来自这套实践。应用自带运行资产，不依赖作者个人笔记目录，也不附带作者的小说正文。

当前界面和内置创作提示词使用中文。项目说明默认英文，提供对应中文版。

## 本地隐私与多元 AI 接入

作品、大纲、设置和 AI 调用记录保存在本机 SQLite 数据库。首次使用默认选择 **Ollama** 并开启 **仅本机模式**。

仅本机模式只允许本机回环地址的本地模型服务——包括 **Ollama** 与 **本地 OpenAI 兼容服务**（LM Studio / llama.cpp / vLLM / MLX-LM 等）——拦截所有外部后端与重定向，并在发送提示词前核实 Ollama 模型的远端属性，拒绝云模型及其别名。核实失败或模型不可用时直接报告错误，不自动转用云端。

在设置页明确关闭「仅使用本机模型」后，还可灵活接入：

- **本机 AI 订阅（本地 CLI）**：**Claude CLI**、**Codex CLI**、**Gemini CLI**，直接复用本机已登录的订阅态，无需额外 API Key。
- **自定义 API**：**自定义 OpenAI 兼容 API**（OpenAI / DeepSeek / 通义千问 / OpenRouter / 任意自建网关）与 **Anthropic / 兼容 API**，支持在设置页直接配置 Base URL 与 API Key（仅存本机 SQLite，前端只展示脱敏尾号，也可由环境变量提供）。

外部调用可能包含作品设定、大纲、摘要，审稿和修订还会包含当前章正文。选择时需明确接受将这些材料交给对应服务。

<p align="center">
  <img src="docs/assets/settings-local-models.png" alt="榫 Tenon 设置页 —— 仅本机隐私防线与本地 Ollama 模型管理" width="100%" />
</p>

## 安装包

| 系统 | 包格式 | 架构 |
|---|---|---|
| macOS | DMG | Apple Silicon、Intel |
| Windows | NSIS 安装程序 | x64 |
| Linux | AppImage | x64 |

首个公开安装包版本尚未发布，后续下载入口为 [GitHub Releases](https://github.com/fulcrel/tenon/releases)。桌面构建工作流生成各平台产物，版本标签只创建草稿 Release，由维护者检查后发布。

安装包包含应用运行所需的 Node.js 和服务器，用户启动榫无需安装 Node.js、npm 或使用终端。本地生成需要另行安装并启动 [Ollama](https://ollama.com/download)。模型权重不随应用打包：按硬件与模型许可选择模型，可在榫的「设置」中下载。

桌面版数据保存在操作系统应用数据目录下的 `Tenon`，不放进安装目录。替换应用保留作品数据；导出物也写入该用户数据目录。Windows 卸载默认保留应用数据。

## 按环节与角色选择模型

设置页提供全局默认模型，以及环节、角色、环节＋角色的覆盖规则。每条规则指定后端和模型，优先级依次为：

1. 本次调用明确指定。
2. 环节＋角色。
3. 环节。
4. 角色。
5. 全局默认。

立项、架构、写作、审稿、修订、状态回写可以选择不同的本地模型。模型是否适合某项任务，需要结合自己的作品与硬件验证，应用不提供未经评测的质量排名。

环节动作、开书访谈、日更台和自主续写共用这套规则。流式信息与调用记录显示实际使用的模型；指定模型未安装时不会换成别的模型。

## 创作流程

日常界面保持极简：单屏建书后可直接通过 4 问访谈生成初版设定，或随时进入写作台开始第一章，人物、大纲与伏笔集中管理。底层保留 46 个环节定义、37 条自动判据、55 张方法论卡片与 14 种核心资源参考，默认折叠在「专家模式」与写作指南抽屉中按需调用，不打扰写作心流。内建 4 套中立写作节奏预设（快节奏连载 / 长线连载 / 情感与关系驱动 / 自由长篇），自动匹配章长与推进提示，不绑定具体商业平台。

- 管理总纲、卷纲、事件线、人物、资源系统和伏笔账本。
- 使用 37 条自动判据与作者判断的主观门禁。
- 使用仓库自带的 55 张方法论卡片和 14 种核心资源参考。
- 由不同角色生成、审稿、修订和记录章节状态。
- 从持久化状态和近期章节摘要装配分层记忆。

**默认 AI 产出需要作者点击「采纳」。** 「自主续写」默认收在高级设置中的实验性开关里：显式开启后才在写作台显示，直接写入章节时仍保留开跑前检查、逐章门禁和 `auto/` 调用记录，不绕过硬项。

章节记忆只取近三章摘要，不回读前文正文。审稿、修订和读者角色仍会读取当前章正文。

<p align="center">
  <img src="docs/assets/stage-console.png" alt="榫 Tenon 环节控制台 —— 立项评分卡、系统判/人工门禁与委员会角色动作（合成示例数据）" width="100%" />
</p>

## 源码开发

使用 Node.js 22.12 或更新版本；`.nvmrc` 和 CI 使用 Node.js 22。

```bash
git clone https://github.com/fulcrel/tenon.git
cd tenon
npm ci
npm run seed
npm run dev
```

打开 http://localhost:3100。源码版数据库为 `data/tenon.db`，服务仅监听本机，没有用户登录鉴权，不应直接暴露到公网。

```bash
npm test
npm run typecheck
npm run build
npm start
```

构建前先停止开发服务，两者共用 `.next`。`seed` 只重建资产表，不替换项目数据。

在目标操作系统与架构上构建桌面安装包：

```bash
npm run desktop:build
npm run desktop:smoke
```

产物写入 `dist/`。SQLite 在暂存服务器内适配 Electron，不修改开发环境的 Node 原生模块。启动检查复制应用到仓库外，使用独立测试数据目录。设计与交付边界见 [评审记录](docs/design/local-desktop.md) 和 [贡献指南](CONTRIBUTING.zh-CN.md)。

## 配置与既有作品

示例见 [`.env.example`](.env.example)。模型、规则、仅本机模式及 Ollama 地址可以在设置页保存，环境变量用于初始默认值和高级运行配置。

| 环境变量 | 用途 |
|---|---|
| `TENON_AI_PROVIDER` | 初始后端（`ollama` / `local-openai` / `claude-cli` / `codex-cli` / `gemini-cli` / `openai-api` / `anthropic-api`），默认 `ollama` |
| `TENON_OLLAMA_URL` | 初始 Ollama 地址，默认 `http://localhost:11434` |
| `TENON_OLLAMA_KEEPALIVE` | Ollama 模型驻留时间，默认 `-1` |
| `TENON_LOCAL_OPENAI_URL` | 本地 OpenAI 兼容服务地址，默认 `http://127.0.0.1:1234/v1` |
| `TENON_OPENAI_BASE_URL` / `OPENAI_API_KEY` | 自定义 OpenAI 兼容 API 的回退地址与密钥 |
| `ANTHROPIC_BASE_URL` / `ANTHROPIC_API_KEY` | Anthropic / 兼容 API 的回退地址与密钥 |
| `TENON_AI_TIMEOUT_MS` | 单次调用总时限，默认 900000 毫秒 |
| `TENON_DB` | 源码版数据库路径 |
| `TENON_EXPORT_DIR` | 源码版导出目录 |

Next.js 读取 `.env.local`，seed/import 脚本只读取进程环境变量。自定义数据库时，初始化、导入和启动需使用同一 `TENON_DB`。桌面数据库和导出目录由应用管理。

```bash
npm run import -- "<项目目录>" --venue long-arc --dry
npm run import -- "<项目目录>" --venue long-arc
```

提取器识别 [`scripts/import.mjs`](scripts/import.mjs) 顶部说明中的 Markdown 约定，默认导入大纲、章标题、摘要、人物和伏笔；正文仅在显式使用 `--with-body` 时导入。未知字段留空并报告。

导出是 Markdown 快照，不会回写结构化数据库。备份前停止应用，复制完整数据目录，包含存在的 SQLite `-wal`、`-shm` 文件。不要向公开 Issue 提交真实作品、数据库或凭据。

## 贡献与安全

见 [贡献指南](CONTRIBUTING.zh-CN.md)、[安全说明](SECURITY.zh-CN.md) 和 [工程约定](CLAUDE.md)。缺陷与功能建议可在 [GitHub Issues](https://github.com/fulcrel/tenon/issues) 提交。

## 开源许可证

Copyright (C) 2026 heyudev。本项目采用 [GNU Affero General Public License v3.0 only](LICENSE)（`AGPL-3.0-only`）开源，版权声明见 [NOTICE](NOTICE)。

- **作品版权归作者所有**：你使用榫创作或保存的小说、大纲、设定等全部内容归作者本人所有，不受本软件 AGPLv3 协议约束。
- **商业授权**：如需闭源分发、打包商业发行或搭建闭源托管服务，请通过 [GitHub](https://github.com/fulcrel/tenon) 联系版权人获取商业许可。
- 桌面服务器与 Electron 发行物继续保留其上游依赖的许可文件。

## 相关项目

- [fulcrel/mindskill](https://github.com/fulcrel/mindskill) — 可审计、可评测的 AI Agent 人格与技能编译器（MIT）。
