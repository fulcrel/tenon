import { db, getSetting, setSetting } from '../db'
import { STAGES } from '../stages'
import { PROVIDERS } from './provider-info'
import {
  API_KEY_PROVIDERS, EMPTY_ROUTING, enforceLocalOnly, isLocalProvider, isProviderId,
  resolveTarget, validateCustomApiUrl, validateLocalOpenaiUrl, validateOllamaUrl, validateRouting,
  type AiSettings, type ApiKeyProviderId, type ApiKeyStatus, type ModelContext, type ModelRouting,
  type ModelTarget, type ProviderId,
} from './model-types'

export const ROUTING_STAGES = [...STAGES.map((s) => s.id), 'interview']

export const DEFAULT_OLLAMA_URL = 'http://localhost:11434'
export const DEFAULT_LOCAL_OPENAI_URL = 'http://127.0.0.1:1234/v1'
export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1'

export function currentProvider(): ProviderId {
  const value = getSetting('ai.provider', process.env.TENON_AI_PROVIDER ?? 'ollama')
  return isProviderId(value) ? value : 'ollama'
}

export function currentModel(provider: ProviderId = currentProvider()): string {
  return getSetting(`ai.model.${provider}`, '').trim() || PROVIDERS.find((p) => p.id === provider)!.defaultModel
}

export function localOnly(): boolean {
  // 旧版本中已显式保存的云端设置继续可用；新安装默认本机。
  return getSetting('ai.localOnly', isLocalProvider(currentProvider()) ? '1' : '0') === '1'
}

export function experimentalAutopilotEnabled(): boolean {
  return getSetting('ai.experimental.autopilot', '0') === '1'
}

export function ollamaBase(): string {
  return validateOllamaUrl(getSetting('ai.ollamaUrl', process.env.TENON_OLLAMA_URL ?? DEFAULT_OLLAMA_URL), localOnly())
}

export function localOpenaiBase(): string {
  return validateLocalOpenaiUrl(
    getSetting('ai.localOpenaiUrl', process.env.TENON_LOCAL_OPENAI_URL ?? DEFAULT_LOCAL_OPENAI_URL),
    localOnly(),
  )
}

export function openaiBase(): string {
  return validateCustomApiUrl(
    getSetting('ai.openaiBaseUrl', process.env.TENON_OPENAI_BASE_URL ?? process.env.OPENAI_BASE_URL ?? DEFAULT_OPENAI_BASE_URL),
    '自定义 OpenAI 兼容 API 地址',
  )
}

export function anthropicBase(): string {
  return validateCustomApiUrl(
    getSetting('ai.anthropicBaseUrl', process.env.TENON_ANTHROPIC_BASE_URL ?? process.env.ANTHROPIC_BASE_URL ?? ''),
    'Anthropic API 地址',
    true,
  )
}

function envApiKey(provider: ApiKeyProviderId): string {
  if (provider === 'anthropic-api') return (process.env.ANTHROPIC_API_KEY ?? '').trim()
  if (provider === 'openai-api') return (process.env.TENON_OPENAI_API_KEY ?? process.env.OPENAI_API_KEY ?? '').trim()
  return (process.env.TENON_LOCAL_OPENAI_API_KEY ?? '').trim()
}

export function resolveApiKey(provider: ApiKeyProviderId): { key: string; source: 'settings' | 'env' | 'none' } {
  const saved = getSetting(`ai.key.${provider}`, '').trim()
  if (saved) return { key: saved, source: 'settings' }
  const env = envApiKey(provider)
  if (env) return { key: env, source: 'env' }
  return { key: '', source: 'none' }
}

function maskKey(key: string): string {
  if (!key) return ''
  return key.length >= 8 ? `••••${key.slice(-4)}` : '••••'
}

export function apiKeyStatus(provider: ApiKeyProviderId): ApiKeyStatus {
  const { key, source } = resolveApiKey(provider)
  return { configured: Boolean(key), source, hint: maskKey(key) }
}

export function modelRouting(): ModelRouting {
  const stored = getSetting('ai.routing.v1', '')
  if (!stored) return { ...EMPTY_ROUTING, rules: [] }
  return validateRouting(JSON.parse(stored), ROUTING_STAGES)
}

export function targetFor(context: ModelContext = {}, override: Partial<ModelTarget> = {}, enforcePolicy = true): ModelTarget {
  const provider = currentProvider()
  const target = resolveTarget(modelRouting(), context, { provider, model: currentModel(provider) }, override, currentModel)
  if (enforcePolicy) {
    enforceLocalOnly(target, localOnly())
    if (target.provider === 'ollama') ollamaBase()
    else if (target.provider === 'local-openai') localOpenaiBase()
    else if (target.provider === 'openai-api') openaiBase()
    else if (target.provider === 'anthropic-api') anthropicBase()
  }
  return target
}

export function readAiSettings(): AiSettings {
  return {
    provider: currentProvider(),
    models: Object.fromEntries(PROVIDERS.map((p) => [p.id, currentModel(p.id)])) as Record<ProviderId, string>,
    localOnly: localOnly(),
    // 设置页必须能修复旧的无效地址；实际调用仍由各 base() 严格校验。
    ollamaUrl: getSetting('ai.ollamaUrl', process.env.TENON_OLLAMA_URL ?? DEFAULT_OLLAMA_URL),
    localOpenaiUrl: getSetting('ai.localOpenaiUrl', process.env.TENON_LOCAL_OPENAI_URL ?? DEFAULT_LOCAL_OPENAI_URL),
    openaiBaseUrl: getSetting('ai.openaiBaseUrl', process.env.TENON_OPENAI_BASE_URL ?? process.env.OPENAI_BASE_URL ?? DEFAULT_OPENAI_BASE_URL),
    anthropicBaseUrl: getSetting('ai.anthropicBaseUrl', process.env.TENON_ANTHROPIC_BASE_URL ?? process.env.ANTHROPIC_BASE_URL ?? ''),
    apiKeys: Object.fromEntries(API_KEY_PROVIDERS.map((p) => [p, apiKeyStatus(p)])) as Record<ApiKeyProviderId, ApiKeyStatus>,
    routing: modelRouting(),
    experimentalAutopilot: experimentalAutopilotEnabled(),
  }
}

export function persistAiSettings(value: AiSettings): void {
  if (!value || !isProviderId(value.provider) || typeof value.localOnly !== 'boolean') throw new Error('无效的 AI 设置')
  enforceLocalOnly({ provider: value.provider, model: '' }, value.localOnly)
  const ollamaUrl = validateOllamaUrl(value.ollamaUrl, value.localOnly)
  const localOpenaiUrl = value.localOpenaiUrl !== undefined
    ? validateLocalOpenaiUrl(value.localOpenaiUrl, value.localOnly)
    : (value.provider === 'local-openai'
        ? validateLocalOpenaiUrl(getSetting('ai.localOpenaiUrl', process.env.TENON_LOCAL_OPENAI_URL ?? DEFAULT_LOCAL_OPENAI_URL), value.localOnly)
        : undefined)
  const openaiBaseUrl = value.openaiBaseUrl !== undefined
    ? validateCustomApiUrl(value.openaiBaseUrl, '自定义 OpenAI 兼容 API 地址')
    : undefined
  const anthropicBaseUrl = value.anthropicBaseUrl !== undefined
    ? validateCustomApiUrl(value.anthropicBaseUrl, 'Anthropic API 地址', true)
    : undefined
  const routing = validateRouting(value.routing, ROUTING_STAGES)
  if (!value.models || typeof value.models !== 'object') throw new Error('无效的默认模型配置')
  const models: (readonly [ProviderId, string])[] = []
  for (const p of PROVIDERS) {
    const model = value.models[p.id]
    if (model === undefined) continue
    if (typeof model !== 'string') throw new Error('无效的默认模型配置')
    models.push([p.id, model.trim()])
  }
  const keyUpdates: (readonly [ApiKeyProviderId, string])[] = []
  for (const p of API_KEY_PROVIDERS) {
    if (value.clearApiKeys?.[p]) {
      keyUpdates.push([p, ''])
      continue
    }
    const next = value.apiKeyInputs?.[p]
    if (next !== undefined) {
      if (typeof next !== 'string') throw new Error('无效的 API 密钥配置')
      if (next.trim()) keyUpdates.push([p, next.trim()])
    }
  }
  db().transaction(() => {
    setSetting('ai.provider', value.provider)
    setSetting('ai.localOnly', value.localOnly ? '1' : '0')
    setSetting('ai.ollamaUrl', ollamaUrl)
    if (localOpenaiUrl !== undefined) setSetting('ai.localOpenaiUrl', localOpenaiUrl)
    if (openaiBaseUrl !== undefined) setSetting('ai.openaiBaseUrl', openaiBaseUrl)
    if (anthropicBaseUrl !== undefined) setSetting('ai.anthropicBaseUrl', anthropicBaseUrl)
    setSetting('ai.routing.v1', JSON.stringify(routing))
    if (typeof value.experimentalAutopilot === 'boolean')
      setSetting('ai.experimental.autopilot', value.experimentalAutopilot ? '1' : '0')
    for (const [provider, model] of models) setSetting(`ai.model.${provider}`, model)
    for (const [provider, key] of keyUpdates) setSetting(`ai.key.${provider}`, key)
  })()
}
