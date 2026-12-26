import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// These fixtures are synthetic; no user database or novel files are opened.
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tenon-ai-test-'))
process.env.TENON_DB = path.join(directory, 'test.db')
delete process.env.TENON_AI_PROVIDER
delete process.env.TENON_OLLAMA_URL
let db: typeof import('../src/lib/db').db
let setSetting: typeof import('../src/lib/db').setSetting
let getSetting: typeof import('../src/lib/db').getSetting
let currentProvider: typeof import('../src/lib/ai/model-settings').currentProvider
let currentModel: typeof import('../src/lib/ai/model-settings').currentModel
let localOnly: typeof import('../src/lib/ai/model-settings').localOnly
let targetFor: typeof import('../src/lib/ai/model-settings').targetFor
let persistAiSettings: typeof import('../src/lib/ai/model-settings').persistAiSettings
let readAiSettings: typeof import('../src/lib/ai/model-settings').readAiSettings
let runAI: typeof import('../src/lib/ai/provider').runAI
let probe: typeof import('../src/lib/ai/provider').probe
let cliEnv: typeof import('../src/lib/ai/provider').cliEnv
let projects: typeof import('../src/lib/repo').projects
let aiRuns: typeof import('../src/lib/repo').aiRuns
before(async () => {
  ;({ db, setSetting, getSetting } = await import('../src/lib/db'))
  ;({ currentProvider, currentModel, localOnly, targetFor, persistAiSettings, readAiSettings } = await import('../src/lib/ai/model-settings'))
  ;({ runAI, probe, cliEnv } = await import('../src/lib/ai/provider'))
  ;({ projects, aiRuns } = await import('../src/lib/repo'))
})
const originalFetch = globalThis.fetch
const calls: { url: string; model: string; redirect?: string }[] = []

function reset() {
  setSetting('ai.provider', 'ollama'); setSetting('ai.localOnly', '1')
  setSetting('ai.ollamaUrl', 'http://localhost:11434')
  setSetting('ai.localOpenaiUrl', 'http://127.0.0.1:1234/v1')
  setSetting('ai.openaiBaseUrl', 'https://api.openai.com/v1')
  setSetting('ai.anthropicBaseUrl', '')
  setSetting('ai.key.local-openai', '')
  setSetting('ai.key.openai-api', '')
  setSetting('ai.key.anthropic-api', '')
  setSetting('ai.experimental.autopilot', '0')
  setSetting('ai.model.ollama', 'default-test-model'); setSetting('ai.routing.v1', '')
  calls.length = 0
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), model: JSON.parse(String(init?.body)).model, redirect: init?.redirect })
    if (String(input).endsWith('/api/show')) return new Response(JSON.stringify({ details: { format: 'gguf' }, model_info: {} }))
    return new Response(JSON.stringify({ message: { content: 'test-output' } }) + '\n' + JSON.stringify({ done: true }))
  }
}
beforeEach(reset)
after(() => { globalThis.fetch = originalFetch; db().close(); fs.rmSync(directory, { recursive: true, force: true }) })

test('new installations default to local models while explicit legacy choices remain valid', () => {
  db().prepare('DELETE FROM settings WHERE key IN (?, ?)').run('ai.provider', 'ai.localOnly')
  assert.equal(currentProvider(), 'ollama'); assert.equal(localOnly(), true)
  setSetting('ai.provider', 'claude-cli')
  assert.equal(currentProvider(), 'claude-cli')
  assert.equal(localOnly(), false)
  setSetting('ai.model.claude-cli', 'legacy-test-model'); assert.equal(currentModel(), 'legacy-test-model')
})

test('invalid saved rules fail before sending any prompt', async () => {
  setSetting('ai.routing.v1', JSON.stringify({ version: 2, rules: [] }))
  await assert.rejects(runAI('test prompt'), /配置版本/)
  assert.equal(calls.length, 0)
})

test('local-only blocks explicit and rule-based cloud choices without fallback', async () => {
  await assert.rejects(runAI('test prompt', { provider: 'anthropic-api', model: 'test-model' }), /仅本机/)
  setSetting('ai.routing.v1', JSON.stringify({ version: 1, rules: [{ role: '审稿人', provider: 'claude-cli', model: 'cloud-test-model' }] }))
  await assert.rejects(runAI('test prompt', { role: '审稿人' }), /仅本机/)
  assert.equal(calls.length, 0)
})

test('execution sends the resolved role model and refuses HTTP redirects', async () => {
  setSetting('ai.routing.v1', JSON.stringify({ version: 1, rules: [{ role: '主笔作者', provider: 'ollama', model: 'writer-test-model' }] }))
  const result = await runAI('test prompt', { role: '写手', stageId: 'g2-draft' })
  assert.deepEqual({ provider: result.provider, model: result.model, text: result.text }, { provider: 'ollama', model: 'writer-test-model', text: 'test-output' })
  assert.deepEqual(calls, [
    { url: 'http://localhost:11434/api/show', model: 'writer-test-model', redirect: 'error' },
    { url: 'http://localhost:11434/api/chat', model: 'writer-test-model', redirect: 'error' },
  ])
})

test('Ollama cloud aliases are rejected before any prompt is sent, regardless of their name', async () => {
  const payloads: Record<string, unknown>[] = []
  globalThis.fetch = async (_input, init) => {
    payloads.push(JSON.parse(String(init?.body)))
    return new Response(JSON.stringify({ remote_host: 'https://ollama.com', remote_model: 'cloud-test-model' }))
  }
  await assert.rejects(runAI('private synthetic test prompt', { model: 'looks-local' }), /远端服务/)
  assert.deepEqual(payloads, [{ model: 'looks-local' }])
})

test('unknown model metadata is rejected, while an actually local model is not blocked by a cloud-looking tag', async () => {
  globalThis.fetch = async () => new Response('{}')
  await assert.rejects(runAI('test prompt'), /信息不足/)
  reset()
  assert.equal((await runAI('test prompt', { model: 'local-test-cloud' })).text, 'test-output')
})

test('the per-call deadline cancels a slow local request', { timeout: 5000 }, async () => {
  let aborted = false
  globalThis.fetch = (_input, init) => new Promise((_resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('test request was not cancelled')), 2000)
    init!.signal!.addEventListener('abort', () => { aborted = true; clearTimeout(timer); reject(init!.signal!.reason) }, { once: true })
  })
  await assert.rejects(runAI('test prompt', { timeoutMs: 20 }))
  assert.equal(aborted, true)
})

test('settings validation happens before any persistent change', () => {
  assert.throws(() => persistAiSettings({ provider: 'ollama', localOnly: true, ollamaUrl: 'https://example.com', models: { ollama: 'x', 'claude-cli': '', 'codex-cli': '', 'anthropic-api': '' }, routing: { version: 1, rules: [] } }))
  assert.equal(getSetting('ai.ollamaUrl'), 'http://localhost:11434')
})

test('the total deadline still ends the call when a backend is waiting without observing its signal', { timeout: 5000 }, async () => {
  let delivered = false
  let timer: ReturnType<typeof setTimeout>
  globalThis.fetch = () => new Promise((resolve) => {
    timer = setTimeout(() => { delivered = true; resolve(new Response(JSON.stringify({ done: true }))) }, 2000)
  })
  try { await assert.rejects(runAI('test prompt', { timeoutMs: 20 })); assert.equal(delivered, false) }
  finally { clearTimeout(timer!) }
})

test('prompt preview and execution agree, and both success and failure audit the resolved model', async () => {
  const { NextRequest } = await import('next/server')
  const { POST } = await import('../src/app/api/ai/route')
  const project = projects.create('Synthetic routing test', 'qidian', '阅文', '男频')
  setSetting('ai.routing.v1', JSON.stringify({ version: 1, rules: [{ stageId: 'b1-market', role: '运营模型', provider: 'ollama', model: 'market-test-model' }] }))
  const request = (preview = false) => new NextRequest('http://localhost/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'stage', projectId: project.id, stageId: 'b1-market', actionId: 'scan', preview }) })
  const preview = await (await POST(request(true))).json()
  assert.equal(preview.model, 'market-test-model'); assert.equal(calls.length, 0)
  const response = await POST(request())
  assert.match(await response.text(), /market-test-model/)
  const success = aiRuns.recent(project.id)[0] as { model: string; provider: string; ok: number }
  assert.deepEqual({ model: success.model, provider: success.provider, ok: success.ok }, { model: 'market-test-model', provider: 'ollama', ok: 1 })
  globalThis.fetch = async () => new Response('missing test model', { status: 404 })
  assert.match(await (await POST(request())).text(), /event: error/)
  const failure = aiRuns.recent(project.id)[0] as { model: string; ok: number }
  assert.equal(failure.model, 'market-test-model'); assert.equal(failure.ok, 0)
  assert.equal(targetFor({ stageId: 'b1-market', role: '运营模型' }).model, preview.model)
})

test('autonomous execution still stops at the original preflight gates without invoking a model', async () => {
  const { autopilot, DEFAULT_OPTS } = await import('../src/lib/ai/autopilot')
  const project = projects.create('Synthetic preflight test', 'qidian', '阅文', '男频')
  const events = []
  for await (const event of autopilot(project.id, DEFAULT_OPTS, new AbortController().signal)) events.push(event)
  assert.equal(events[0].t, 'blocked'); assert.equal(calls.length, 0)
})

test('local OpenAI-compatible servers run under local-only loopback guard and filter reasoning output', async () => {
  const seen: { url: string; auth?: string | null; redirect?: string }[] = []
  globalThis.fetch = async (input, init) => {
    const headers = new Headers(init?.headers)
    seen.push({ url: String(input), auth: headers.get('authorization'), redirect: init?.redirect })
    return new Response(
      'data: {"choices":[{"delta":{"reasoning_content":"hidden","content":"<think>draft</think>本地正文"}}]}\n' +
      'data: [DONE]\n',
      { headers: { 'content-type': 'text/event-stream' } },
    )
  }
  setSetting('ai.localOpenaiUrl', 'http://127.0.0.1:1234/v1')
  setSetting('ai.key.local-openai', 'local-token-1234')
  const res = await runAI('test prompt', { provider: 'local-openai', model: 'qwen3-local' })
  assert.equal(res.text, '本地正文')
  assert.deepEqual(seen, [{ url: 'http://127.0.0.1:1234/v1/chat/completions', auth: 'Bearer local-token-1234', redirect: 'error' }])

  setSetting('ai.localOpenaiUrl', 'https://api.example.com/v1')
  await assert.rejects(runAI('test prompt', { provider: 'local-openai', model: 'qwen3-local' }), /仅本机/)
})

test('custom OpenAI API keys are stored masked, kept on blank save, cleared explicitly, and never probed externally in local-only mode', async () => {
  const requests: { url: string; auth?: string | null }[] = []
  globalThis.fetch = async (input, init) => {
    const headers = new Headers(init?.headers)
    requests.push({ url: String(input), auth: headers.get('authorization') })
    return new Response(
      'data: {"choices":[{"delta":{"content":"来自自定义网关"},"finish_reason":"stop"}]}\ndata: [DONE]\n',
      { headers: { 'content-type': 'text/event-stream' } },
    )
  }

  // Persist a custom key while staying local-only first: probe must not touch the network.
  persistAiSettings({
    provider: 'ollama',
    localOnly: true,
    ollamaUrl: 'http://localhost:11434',
    openaiBaseUrl: 'https://gateway.example.com/v1',
    models: { ollama: 'default-test-model', 'openai-api': 'custom-writer' },
    apiKeyInputs: { 'openai-api': 'sk-test-secret-9876' },
    routing: { version: 1, rules: [] },
  })
  const masked = readAiSettings()
  assert.equal(JSON.stringify(masked).includes('sk-test-secret-9876'), false)
  assert.deepEqual(masked.apiKeys?.['openai-api'], { configured: true, source: 'settings', hint: '••••9876' })

  const localProbe = await probe('openai-api')
  assert.equal(requests.length, 0)
  assert.match(localProbe.detail, /不发外网探测/)

  // Blank input preserves saved key when switching to custom API.
  persistAiSettings({
    ...masked,
    localOnly: false,
    provider: 'openai-api',
    apiKeyInputs: { 'openai-api': '' },
  })
  const res = await runAI('test prompt')
  assert.equal(res.text, '来自自定义网关')
  assert.deepEqual(requests, [{ url: 'https://gateway.example.com/v1/chat/completions', auth: 'Bearer sk-test-secret-9876' }])

  // Explicit clear removes the stored key.
  persistAiSettings({
    ...readAiSettings(),
    clearApiKeys: { 'openai-api': true },
  })
  assert.equal(getSetting('ai.key.openai-api'), '')
})

test('cliEnv strips parent agent credentials including Gemini/Google/OpenAI/Anthropic keys', () => {
  const prev = {
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
  }
  process.env.ANTHROPIC_API_KEY = 'parent-a'
  process.env.OPENAI_API_KEY = 'parent-o'
  process.env.GEMINI_API_KEY = 'parent-g'
  process.env.GOOGLE_API_KEY = 'parent-go'
  try {
    const env = cliEnv()
    assert.equal(env.ANTHROPIC_API_KEY, undefined)
    assert.equal(env.OPENAI_API_KEY, undefined)
    assert.equal(env.GEMINI_API_KEY, undefined)
    assert.equal(env.GOOGLE_API_KEY, undefined)
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
})

test('autopilot API route blocks POST when experimental toggle is disabled and allows preflight when enabled', async () => {
  const { NextRequest } = await import('next/server')
  const { POST } = await import('../src/app/api/autopilot/route')
  const project = projects.create('Synthetic autopilot gate test', 'long-arc', '长线连载', '长线')

  const blocked = await POST(new NextRequest('http://localhost/api/autopilot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId: project.id }),
  }))
  assert.equal(blocked.status, 403)

  setSetting('ai.experimental.autopilot', '1')
  const allowed = await POST(new NextRequest('http://localhost/api/autopilot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId: project.id }),
  }))
  assert.equal(allowed.status, 200)
  assert.match(await allowed.text(), /"t":"blocked"/)
  assert.equal(calls.length, 0)
})
