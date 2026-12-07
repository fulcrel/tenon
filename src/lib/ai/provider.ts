import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { localOnly, ollamaBase, targetFor } from './model-settings'
import { readOllamaChat } from './ollama-stream'
import { remoteOllamaModel, requireLocalOllamaModel } from './ollama-models'
import type { ModelContext, ProviderId } from './model-types'
import { PROVIDERS } from './provider-info'

export { PROVIDERS } from './provider-info'
export type { ProviderInfo } from './provider-info'
export type { ProviderId } from './model-types'
export { currentProvider, currentModel } from './model-settings'

/** 跑 AI 的工作目录：独立空目录，避免 CLI 把本仓库的 CLAUDE.md / git 状态带进上下文 */
let cliDirectory: string | undefined
function workdir(): string {
  return cliDirectory ??= fs.mkdtempSync(path.join(os.tmpdir(), 'tenon-ai-'))
}

export interface RunOpts extends ModelContext {
  system?: string
  provider?: ProviderId
  model?: string
  /** 流式回调：拿到增量文本 */
  onChunk?: (t: string) => void
  signal?: AbortSignal
  /** 默认沿用 AI 接口原有的 900 秒预算；测试可传较短预算。 */
  timeoutMs?: number
}

export interface RunResult {
  text: string
  provider: ProviderId
  model: string
  ms: number
}

export async function runAI(prompt: string, opts: RunOpts = {}): Promise<RunResult> {
  const { provider, model } = targetFor(opts, { provider: opts.provider, model: opts.model })
  const timeoutMs = opts.timeoutMs ?? Number(process.env.TENON_AI_TIMEOUT_MS ?? 900_000)
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647)
    throw new Error('TENON_AI_TIMEOUT_MS 必须是有效的正整数毫秒数')
  const deadline = AbortSignal.timeout(timeoutMs)
  const signal = opts.signal ? AbortSignal.any([opts.signal, deadline]) : deadline
  signal.throwIfAborted()
  const runOpts = { ...opts, signal, onChunk: (chunk: string) => { if (!signal.aborted) opts.onChunk?.(chunk) } }
  const t0 = Date.now()
  let operation: Promise<string>

  if (provider === 'anthropic-api') {
    operation = viaApi(prompt, model, runOpts)
  } else if (provider === 'ollama') {
    operation = viaOllama(prompt, model, runOpts)
  } else if (provider === 'codex-cli') {
    operation = viaCodex(prompt, model, runOpts)
  } else {
    operation = viaClaude(prompt, model, runOpts)
  }

  // SDK 的重试等待未必监听 signal；调用方的总时限不应被那段等待延长。
  const text = await new Promise<string>((resolve, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(signal.reason) }
    signal.addEventListener('abort', abort, { once: true })
    operation.then(
      (value) => { signal.removeEventListener('abort', abort); resolve(value) },
      (error) => { signal.removeEventListener('abort', abort); reject(error) },
    )
    if (signal.aborted) abort()
  })
  signal.throwIfAborted()
  return { text: text.trim(), provider, model, ms: Date.now() - t0 }
}

/* ── Anthropic API ────────────────────────────── */

async function viaApi(prompt: string, model: string, opts: RunOpts): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error('未设置 ANTHROPIC_API_KEY。在项目根目录的 .env.local 里加上，或在设置里改用 Claude CLI 后端。')
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: key })
  let out = ''
  const stream = client.messages.stream(
    {
      model,
      max_tokens: 16000,
      system: opts.system,
      messages: [{ role: 'user', content: prompt }],
    },
    { signal: opts.signal },
  )
  stream.on('text', (t) => {
    out += t
    opts.onChunk?.(t)
  })
  await stream.finalMessage()
  return out
}

/* ── CLI 通用执行 ─────────────────────────────── */

/**
 * CLI 子进程的环境。
 * 若本应用是从另一个 agent 会话里启动的，父进程环境里可能带着**那个会话专用**的鉴权变量，
 * 传给子 CLI 会直接 401。这里把它们摘掉，让 CLI 走用户自己的登录态。
 */
const STRIP =
  /^(ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL|MODEL|SMALL_FAST_MODEL|CUSTOM_HEADERS)|CLAUDE_CODE_.*|CLAUDECODE|CLAUDE_CONFIG_DIR|AWS_BEARER_TOKEN_BEDROCK|OPENAI_API_KEY)$/

function cliEnv(): Record<string, string> {
  const env: Record<string, string> = { NO_COLOR: '1' }
  for (const [k, v] of Object.entries(process.env))
    if (!STRIP.test(k) && typeof v === 'string') env[k] = v
  return env
}

function exec(
  cmd: string,
  args: string[],
  stdin: string,
  opts: RunOpts,
  hint: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: workdir(), env: cliEnv() as NodeJS.ProcessEnv })
    let out = ''
    let err = ''
    let forcedKill: ReturnType<typeof setTimeout> | undefined
    const kill = () => {
      child.kill('SIGTERM')
      forcedKill = setTimeout(() => child.kill('SIGKILL'), 1000)
      forcedKill.unref()
    }
    opts.signal?.addEventListener('abort', kill, { once: true })
    if (opts.signal?.aborted) kill()

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (d: string) => {
      out += d
      opts.onChunk?.(d)
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (d: string) => (err += d))
    child.on('error', (e) =>
      reject(new Error(`无法启动 ${cmd}：${e.message}。${hint}`)),
    )
    child.on('close', (code) => {
      opts.signal?.removeEventListener('abort', kill)
      if (forcedKill) clearTimeout(forcedKill)
      if (opts.signal?.aborted) reject(opts.signal.reason)
      else if (code === 0) resolve(out)
      else reject(new Error(`${cmd} 退出码 ${code}${err ? `：${err.slice(0, 600)}` : ''}`))
    })
    child.stdin.write(stdin)
    child.stdin.on('error', reject)
    child.stdin.end()
  })
}

/* ── claude CLI ───────────────────────────────── */

async function viaClaude(prompt: string, model: string, opts: RunOpts): Promise<string> {
  const args = [
    '-p',
    '--output-format', 'text',
    '--model', model,
    // 不加载任何 MCP server，省启动时间也避免副作用
    '--strict-mcp-config',
    '--mcp-config', '{"mcpServers":{}}',
  ]
  if (opts.system) args.push('--append-system-prompt', opts.system)
  return exec('claude', args, prompt, opts, '确认 claude CLI 已安装并已登录（终端里跑一次 `claude` 试试）。')
}

/**
 * 某个后端的候选模型清单。
 * Ollama 现查本机实拉的（你随时会 pull 新模型，写死就会过时）；其余用静态清单。
 * 查不到就返回空数组——界面会退回自由输入，不挡路。
 */
export async function listModels(p: ProviderId): Promise<string[]> {
  if (p !== 'ollama') return PROVIDERS.find((x) => x.id === p)?.models ?? []
  try {
    const r = await fetch(`${ollamaBase()}/api/tags`, { signal: AbortSignal.timeout(3000), redirect: 'error' })
    if (!r.ok) return []
    const j = (await r.json()) as { models?: { name: string; remote_host?: string; remote_model?: string }[] }
    return (j.models ?? []).filter((m) => !localOnly() || !remoteOllamaModel(m)).map((m) => m.name).sort()
  } catch {
    return []
  }
}

/* ── Ollama（本地） ────────────────────────────── */

/**
 * 模型在内存里留多久。
 *
 * 默认 -1＝常驻，直到你关掉 Ollama 或它要给别的模型腾地方。
 * 理由是这套系统的实际节奏：写一整天，中间穿插改稿、查资料、发呆，
 * 两次调用隔一两个小时很正常。Ollama 的计时从**上次调用结束**起算，
 * 用「30m」这种有限值，等于每隔一阵就重付一次加载费（大模型几百秒）。
 *
 * 内存吃紧就用 TENON_OLLAMA_KEEPALIVE 调：'30m' 有限期，'0' 用完立刻释放。
 */
function keepAlive(): string | number {
  const v = process.env.TENON_OLLAMA_KEEPALIVE
  if (v == null || v === '') return -1
  // Ollama 的 keep_alive 收「时长字符串」或「秒数」。纯数字要按数字发，
  // 发成字符串会被当时长解析，"-1" 解析失败就退回默认的 5 分钟，静默失效。
  return /^-?\d+$/.test(v.trim()) ? Number(v) : v
}

async function viaOllama(prompt: string, model: string, opts: RunOpts): Promise<string> {
  const base = ollamaBase()
  if (localOnly()) await requireLocalOllamaModel(model, opts.signal)
  let res: Response
  try {
    res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      signal: opts.signal,
      body: JSON.stringify({
        model,
        stream: true,
        think: false,
        keep_alive: keepAlive(),
        messages: [
          ...(opts.system ? [{ role: 'system', content: opts.system }] : []),
          { role: 'user', content: prompt },
        ],
      }),
    })
  } catch (e) {
    throw new Error(`连不上 Ollama（${base}）：${(e as Error).message}。确认服务已启动。`)
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    if (res.status === 404) throw new Error(`Ollama 里没有模型「${model}」。先执行：ollama pull ${model}`)
    throw new Error(`Ollama 返回 ${res.status}${body ? `：${body.slice(0, 300)}` : ''}`)
  }
  if (!res.body) throw new Error('Ollama 没有返回流')

  return readOllamaChat(res.body, opts.onChunk)
}

/* ── codex CLI ────────────────────────────────── */

async function viaCodex(prompt: string, model: string, opts: RunOpts): Promise<string> {
  const outFile = path.join(workdir(), `out-${randomUUID()}.txt`)
  const args = [
    'exec',
    '--skip-git-repo-check',
    '--color', 'never',
    '-m', model,
    '-o', outFile,
    '-',
  ]
  const body = opts.system ? `${opts.system}\n\n---\n\n${prompt}` : prompt
  // codex 的 stdout 混着执行日志，最终答案取 --output-last-message 落盘的那份
  try {
    const raw = await exec('codex', args, body, { ...opts, onChunk: undefined }, '确认 codex CLI 已安装并已登录。')
    if (fs.existsSync(outFile)) {
      const last = fs.readFileSync(outFile, 'utf8')
      if (last.trim()) { opts.onChunk?.(last); return last }
    }
    opts.onChunk?.(raw)
    return raw
  } finally {
    fs.rmSync(outFile, { force: true })
  }
}

/* ── 可用性自检 ───────────────────────────────── */

export async function probe(p: ProviderId): Promise<{ ok: boolean; detail: string }> {
  if (p === 'anthropic-api')
    return process.env.ANTHROPIC_API_KEY
      ? { ok: true, detail: '已读到 ANTHROPIC_API_KEY' }
      : { ok: false, detail: '未设置 ANTHROPIC_API_KEY' }
  if (p === 'ollama') {
    try {
      const r = await fetch(`${ollamaBase()}/api/tags`, { signal: AbortSignal.timeout(3000), redirect: 'error' })
      if (!r.ok) return { ok: false, detail: `Ollama 返回 ${r.status}` }
      const j = (await r.json()) as { models?: { name: string; remote_host?: string; remote_model?: string }[] }
      const names = (j.models ?? []).filter((m) => !localOnly() || !remoteOllamaModel(m)).map((m) => m.name)
      return names.length
        ? { ok: true, detail: `已拉 ${names.length} 个：${names.slice(0, 4).join('、')}` }
        : { ok: false, detail: '服务已启动，当前模式没有可用模型。请先下载可在本机运行的模型' }
    } catch {
      return { ok: false, detail: `连不上 ${ollamaBase()}，确认 Ollama 已启动` }
    }
  }
  const cmd = p === 'claude-cli' ? 'claude' : 'codex'
  return new Promise((resolve) => {
    const c = spawn(cmd, ['--version'], { cwd: workdir(), env: cliEnv() as NodeJS.ProcessEnv })
    const timeout = setTimeout(() => { c.kill('SIGKILL'); resolve({ ok: false, detail: `${cmd} --version 超时` }) }, 3000)
    let out = ''
    c.stdout.on('data', (d) => (out += d))
    c.on('error', () => { clearTimeout(timeout); resolve({ ok: false, detail: `未找到 ${cmd} 命令` }) })
    c.on('close', (code) =>
      { clearTimeout(timeout); resolve(code === 0 ? { ok: true, detail: out.trim().slice(0, 80) } : { ok: false, detail: `${cmd} --version 失败` }) },
    )
  })
}
