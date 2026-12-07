# 参与贡献

[English](CONTRIBUTING.md) | [简体中文](CONTRIBUTING.zh-CN.md)

榫欢迎缺陷修复、文档改进和小说创作流程的改进。较大的功能或数据结构调整，先通过 Issue 说明使用场景和预期行为，再提交实现。

## 本地开发

建议使用 Node.js 22.12 或更新版本，与 [`.nvmrc`](.nvmrc) 和 CI 的 Node.js 22 保持一致。

```bash
npm ci
npm run seed
npm run dev
```

页面地址为 http://localhost:3100。AI 后端配置见 [README](README.md#ai-后端)。

`npm run seed` 会重建方法论卡片和核心资源参考，不修改项目数据。开发时使用空数据库或独立的开发数据库，不提交真实作品、数据库、导出物或凭据。

## 修改约定

项目结构、界面风格和工程约束见 [CLAUDE.md](CLAUDE.md)。这些约束适用于人工贡献和 AI 辅助开发。

- 调查和开发只使用大纲、摘要、人物档案等已授权数据，不读取或引用作者的小说正文。系统运行时的写手、审稿人等角色按功能需要处理正文。
- 默认 AI 产出经「采纳」确认后写入项目数据；显式开启的自主续写保留前置检查、每章门禁和 `auto/` 调用记录。
- 门禁硬项不可绕过。章节记忆使用近三章摘要，不改成回读正文。
- CLI 后端继续通过 `cliEnv()` 启动，避免继承其他 agent 会话的鉴权变量。
- 提取器默认不导入正文。解析失败时留空并报告，不猜测项目事实。
- 运行时资产保存在仓库内，不添加个人机器的固定路径，不复制仓库外的整篇资料。
- 代码沿用现有 TypeScript 风格和中文注释；界面保持「宋版书 × 控制台」的设计约定。

涉及共享入口、远程调用、持久化、异步任务或旧数据兼容时，修改前在 Issue 或 PR 中记录目标、实际调用方、现有行为的代码出处、方案取舍、验证方法和回滚对象。远程调用还需核对超时、重试与总耗时。

## 验证与提交

代码修改至少运行：

```bash
npm run typecheck
npm test
npm run build
```

构建前停止开发服务：两者共用 `.next`，同时运行会损坏开发产物。CI 在干净环境中执行安装、生产依赖漏洞审计、类型检查、资产初始化和构建，不调用 AI 后端，也不需要 API key。

功能或缺陷修复需按风险添加有意义的回归测试，执行命令为 `npm test`。不能把类型检查或构建成功当成业务验证。

PR 应说明修改前后的行为、影响范围、执行过的验证及其结果。运行时 UI、真实 AI 调用或其他未验证部分需要明确列出。一次提交集中处理一个问题，不混入无关重构或格式调整。

提交 Issue 和 PR 时使用最小复现材料，移除小说正文、API key、私人路径和个人信息。安全漏洞的报告方式见 [SECURITY.md](SECURITY.md)。

## 本地模型与安装包

模型规则必须同时覆盖手动生成、开书访谈和自主续写，预览与成功/失败记录显示实际目标。仅本机模式不回退云端；Ollama 的云模型与别名按实际远端属性拦截，不按名称推断。

```bash
npm run desktop:build
npm run desktop:smoke
```

在目标系统和架构构建。桌面包包含完整服务器和 Electron 适配的 SQLite，保留依赖许可文件，不携带模型权重和作品数据。启动检查复制应用到仓库外，用独立测试目录，防止遗漏依赖时从开发机错误回读。

macOS 应用签名/公证与 Windows 签名需要实际凭据。构建默认不自动使用个人钥匙串身份，不把凭据写进仓库。版本标签只创建草稿 Release，公开发布前检查许可证、产物与各平台验证。详见 [设计记录](docs/design/local-desktop.md)。

## 安全依赖维护

Next.js 保持 15.x，最低版本为 15.5.29，涵盖上游的 [Windows 远程代码执行修复](https://github.com/vercel/next.js/security/advisories/GHSA-p293-qw3h-jr36)、[缓存污染修复](https://github.com/vercel/next.js/security/advisories/GHSA-4jqv-mc3x-m676) 以及 `15.5.29` 的安全修复（[GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw)、[GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r)、[GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2)、[GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2)、[GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385)）。此调整影响开发服务、生产服务和构建，不修改 AI 后端、项目数据或业务规则。

Next.js 15.5.29 的 npm 元数据仍固定依赖 PostCSS 8.4.31。因此 `package.json` 对 `next` 下的 `postcss`
定向覆盖为 `^8.5.29`，处理旧版 PostCSS 的 [源码映射文件读取漏洞](https://github.com/postcss/postcss/security/advisories/GHSA-fxqj-rqcc-2cmp)。
与升级到 Next.js 新主版本相比，这种方式保留现有 App Router 配置；代价是需要维护这项覆盖。
后续升级 Next.js 时，确认其依赖已包含修复，再删除覆盖。

依赖更新通过 `npm ci`、类型检查、资产初始化、构建、页面加载和 `npm audit --omit=dev` 验证；
生产依赖审计只覆盖 npm 已知漏洞，不替代业务或真实 AI 调用验证。回滚时一同恢复 `package.json` 和 `package-lock.json`。

## 贡献授权

本项目采用 [AGPL-3.0-only](LICENSE) 开源（`Copyright (C) 2026 heyudev`）。提交 Pull Request 或补丁即表示你确认对所提交内容拥有合法权利，并授予项目版权人（`heyudev`）永久、不可撤销、全球范围、免版税的许可，可将你的贡献以 AGPL-3.0-only 以及其他开源或商业许可方式分发和再授权。
