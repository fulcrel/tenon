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
let runAI: typeof import('../src/lib/ai/provider').runAI
let projects: typeof import('../src/lib/repo').projects
let aiRuns: typeof import('../src/lib/repo').aiRuns
before(async () => {
  ;({ db, setSetting, getSetting } = await import('../src/lib/db'))
  ;({ currentProvider, currentModel, localOnly, targetFor, persistAiSettings } = await import('../src/lib/ai/model-settings'))
  ;({ runAI } = await import('../src/lib/ai/provider'))
  ;({ projects, aiRuns } = await import('../src/lib/repo'))
})
const originalFetch = globalThis.fetch
const calls: { url: string; model: string; redirect?: string }[] = []

function reset() {
  setSetting('ai.provider', 'ollama'); setSetting('ai.localOnly', '1')
  setSetting('ai.ollamaUrl', 'http://localhost:11434')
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
