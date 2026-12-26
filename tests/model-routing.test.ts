import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canonicalRole, chapterStage, enforceLocalOnly, resolveTarget,
  validateCustomApiUrl, validateLocalOpenaiUrl, validateOllamaUrl, validateRouting,
  type ModelRouting,
} from '../src/lib/ai/model-types'

const fallback = { provider: 'ollama' as const, model: 'default-test-model' }
const rules: ModelRouting = { version: 1, rules: [
  { role: '主笔作者', provider: 'ollama', model: 'writer-test-model' },
  { stageId: 'g2-draft', provider: 'ollama', model: 'stage-test-model' },
  { stageId: 'g2-draft', role: '主笔作者', provider: 'ollama', model: 'pair-test-model' },
] }

test('a stage-and-role rule takes precedence independent of array order', () => {
  for (const ordered of [rules.rules, [...rules.rules].reverse()])
    assert.equal(resolveTarget({ version: 1, rules: ordered }, { stageId: 'g2-draft', role: '写手' }, fallback).model, 'pair-test-model')
})
test('stage overrides role, and unmatched calls keep the global default', () => {
  const config = { version: 1 as const, rules: rules.rules.slice(0, 2) }
  assert.equal(resolveTarget(config, { stageId: 'g2-draft', role: '主笔作者' }, fallback).model, 'stage-test-model')
  assert.equal(resolveTarget(config, { role: '主笔作者' }, fallback).model, 'writer-test-model')
  assert.deepEqual(resolveTarget(config, { role: '审稿人' }, fallback), fallback)
})
test('explicit backend overrides use that backend model, never a model from a different backend rule', () => {
  const selected = resolveTarget(rules, { stageId: 'g2-draft', role: '写手' }, fallback, { provider: 'claude-cli' }, () => 'cloud-test-model')
  assert.deepEqual(selected, { provider: 'claude-cli', model: 'cloud-test-model' })
  assert.equal(resolveTarget(rules, { role: '写手' }, fallback, { model: 'explicit-test-model' }).model, 'explicit-test-model')
})
test('chapter roles map to actual production branches; automatic revision is not human polishing', () => {
  assert.equal(canonicalRole('写手'), '主笔作者')
  assert.equal(chapterStage('写手'), 'g2-draft')
  assert.equal(chapterStage('记录员'), 'g5-writeback')
  for (const role of ['审稿人', '修订师', '读者模型', '运营模型']) assert.equal(chapterStage(role), 'g4-gate')
  assert.throws(() => chapterStage('unknown'), /未知/)
})
test('bad routing documents cannot silently fall back to a cloud default', () => {
  for (const config of [null, { version: 2, rules: [] }, { version: 1, rules: [{ role: '主笔作者', provider: 'cloud-unknown', model: 'x' }] }, { version: 1, rules: [{ role: '主笔作者', provider: 'ollama', model: '' }] }, { version: 1, rules: [{ stageId: 'unknown', provider: 'ollama', model: 'x' }] }, { version: 1, rules: [{ provider: 'ollama', model: 'x' }] }])
    assert.throws(() => validateRouting(config, ['g2-draft']))
  assert.throws(() => validateRouting({ version: 1, rules: [rules.rules[0], { ...rules.rules[0], role: '写手' }] }, ['g2-draft']), /两条/)
})
test('local-only mode rejects every external backend and non-loopback local addresses', () => {
  for (const provider of ['claude-cli', 'codex-cli', 'gemini-cli', 'openai-api', 'anthropic-api'] as const)
    assert.throws(() => enforceLocalOnly({ provider, model: 'x' }, true), /仅本机/)
  enforceLocalOnly(fallback, true)
  enforceLocalOnly({ provider: 'local-openai', model: 'qwen3' }, true)
  for (const url of ['http://localhost:11434/', 'http://127.0.0.1:11434', 'http://[::1]:11434']) assert.ok(validateOllamaUrl(url, true))
  for (const url of ['https://example.com', 'http://localhost.example.com', 'http://user:pass@localhost:11434', 'file:///tmp/model']) assert.throws(() => validateOllamaUrl(url, true))
  assert.equal(validateOllamaUrl('http://192.168.1.2:11434', false), 'http://192.168.1.2:11434')

  assert.equal(validateLocalOpenaiUrl('http://127.0.0.1:1234/v1/', true), 'http://127.0.0.1:1234/v1')
  assert.throws(() => validateLocalOpenaiUrl('https://api.openai.com/v1', true), /仅本机/)
  assert.equal(validateLocalOpenaiUrl('http://192.168.1.9:1234/v1', false), 'http://192.168.1.9:1234/v1')

  assert.equal(validateCustomApiUrl('https://api.deepseek.com/v1/', '自定义 API'), 'https://api.deepseek.com/v1')
  assert.equal(validateCustomApiUrl('', 'Anthropic API', true), '')
  assert.throws(() => validateCustomApiUrl('', '自定义 API', false), /不能为空/)
  assert.throws(() => validateCustomApiUrl('https://user:pass@api.example.com/v1', '自定义 API'), /不含凭据/)
})
