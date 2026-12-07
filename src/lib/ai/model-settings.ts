import { db, getSetting, setSetting } from '../db'
import { STAGES } from '../stages'
import { PROVIDERS } from './provider-info'
import {
  EMPTY_ROUTING, enforceLocalOnly, isProviderId, resolveTarget, validateOllamaUrl, validateRouting,
  type AiSettings, type ModelContext, type ModelRouting, type ModelTarget, type ProviderId,
} from './model-types'

export const ROUTING_STAGES = [...STAGES.map((s) => s.id), 'interview']

export function currentProvider(): ProviderId {
  const value = getSetting('ai.provider', process.env.TENON_AI_PROVIDER ?? 'ollama')
  return isProviderId(value) ? value : 'ollama'
}

export function currentModel(provider: ProviderId = currentProvider()): string {
  return getSetting(`ai.model.${provider}`, '').trim() || PROVIDERS.find((p) => p.id === provider)!.defaultModel
}

export function localOnly(): boolean {
  // 旧版本中已显式保存的云端设置继续可用；新安装默认本机。
  return getSetting('ai.localOnly', currentProvider() === 'ollama' ? '1' : '0') === '1'
}

export function ollamaBase(): string {
  return validateOllamaUrl(getSetting('ai.ollamaUrl', process.env.TENON_OLLAMA_URL ?? 'http://localhost:11434'), localOnly())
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
  }
  return target
}

export function readAiSettings(): AiSettings {
  return {
    provider: currentProvider(),
    models: Object.fromEntries(PROVIDERS.map((p) => [p.id, currentModel(p.id)])) as Record<ProviderId, string>,
    localOnly: localOnly(),
    // 设置页必须能修复旧的无效地址；实际调用仍由 ollamaBase() 严格校验。
    ollamaUrl: getSetting('ai.ollamaUrl', process.env.TENON_OLLAMA_URL ?? 'http://localhost:11434'),
    routing: modelRouting(),
  }
}

export function persistAiSettings(value: AiSettings): void {
  if (!value || !isProviderId(value.provider) || typeof value.localOnly !== 'boolean') throw new Error('无效的 AI 设置')
  enforceLocalOnly({ provider: value.provider, model: '' }, value.localOnly)
  const url = validateOllamaUrl(value.ollamaUrl, value.localOnly)
  const routing = validateRouting(value.routing, ROUTING_STAGES)
  const models = PROVIDERS.map((p) => {
    const model = value.models?.[p.id]
    if (typeof model !== 'string') throw new Error('无效的默认模型配置')
    return [p.id, model.trim()] as const
  })
  db().transaction(() => {
    setSetting('ai.provider', value.provider)
    setSetting('ai.localOnly', value.localOnly ? '1' : '0')
    setSetting('ai.ollamaUrl', url)
    setSetting('ai.routing.v1', JSON.stringify(routing))
    for (const [provider, model] of models) setSetting(`ai.model.${provider}`, model)
  })()
}
