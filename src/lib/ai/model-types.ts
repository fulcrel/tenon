/** 客户端与服务端共用的模型配置，不引入数据库或 Node 模块。 */
export const PROVIDER_IDS = [
  'ollama',
  'local-openai',
  'claude-cli',
  'codex-cli',
  'gemini-cli',
  'openai-api',
  'anthropic-api',
] as const
export type ProviderId = (typeof PROVIDER_IDS)[number]

export const LOCAL_PROVIDER_IDS = ['ollama', 'local-openai'] as const
export type LocalProviderId = (typeof LOCAL_PROVIDER_IDS)[number]

export const API_KEY_PROVIDERS = ['local-openai', 'openai-api', 'anthropic-api'] as const
export type ApiKeyProviderId = (typeof API_KEY_PROVIDERS)[number]

export type ProviderGroup = 'local' | 'subscription' | 'api'

export const AI_ROLES = [
  '总导演', '总策划', '人物导演', '主笔作者', '架构师', '审稿人',
  '修订师', '记录员', '编辑系统', '读者模型', '运营模型', '开书访谈',
] as const

export interface ModelTarget {
  provider: ProviderId
  model: string
}

export interface ModelRule extends ModelTarget {
  stageId?: string
  role?: string
}

export interface ModelRouting {
  version: 1
  rules: ModelRule[]
}

export interface ModelContext {
  stageId?: string
  role?: string
}

export interface ApiKeyStatus {
  configured: boolean
  source: 'settings' | 'env' | 'none'
  /** 脱敏尾号提示，绝不含完整密钥 */
  hint: string
}

export interface AiSettings {
  provider: ProviderId
  models: Partial<Record<ProviderId, string>>
  localOnly: boolean
  ollamaUrl: string
  /** 本地 OpenAI 兼容服务地址（LM Studio / llama.cpp / vLLM / MLX 等） */
  localOpenaiUrl?: string
  /** 自定义 OpenAI 兼容 API 的 Base URL */
  openaiBaseUrl?: string
  /** 自定义 Anthropic / 兼容 API 的 Base URL（留空使用官方默认端点） */
  anthropicBaseUrl?: string
  /** 仅服务端下发给 UI 的脱敏状态，不传明文密钥 */
  apiKeys?: Record<ApiKeyProviderId, ApiKeyStatus>
  /** 仅保存时提交的新密钥；留空表示保持既有密钥不变 */
  apiKeyInputs?: Partial<Record<ApiKeyProviderId, string>>
  /** 显式清除已保存在设置中的密钥 */
  clearApiKeys?: Partial<Record<ApiKeyProviderId, boolean>>
  routing: ModelRouting
  /** 实验性功能：在写作台显示“自主续写”切换，默认关闭 */
  experimentalAutopilot?: boolean
}

export const EMPTY_ROUTING: ModelRouting = { version: 1, rules: [] }

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDER_IDS as readonly string[]).includes(value)
}

export function isLocalProvider(provider: ProviderId): boolean {
  return (LOCAL_PROVIDER_IDS as readonly string[]).includes(provider)
}

export function canonicalRole(role?: string): string | undefined {
  return role === '写手' ? '主笔作者' : role
}

/** 修订来自审校返修循环，不属于要求作者人工过手的 g3-polish。 */
export function chapterStage(role: string): string {
  const normalized = canonicalRole(role)
  if (normalized === '主笔作者') return 'g2-draft'
  if (normalized === '记录员') return 'g5-writeback'
  if (['审稿人', '修订师', '读者模型', '运营模型'].includes(normalized ?? '')) return 'g4-gate'
  throw new Error(`未知的流水线角色：${role}`)
}

export function routingKey(rule: ModelContext): string {
  return `${rule.stageId ?? ''}/${canonicalRole(rule.role) ?? ''}`
}

export function validateRouting(value: unknown, stageIds: readonly string[]): ModelRouting {
  if (!value || typeof value !== 'object') throw new Error('模型路由配置必须是对象')
  const config = value as Record<string, unknown>
  if (config.version !== 1 || !Array.isArray(config.rules)) throw new Error('不支持的模型路由配置版本')
  const keys = new Set<string>()
  const rules = config.rules.map((entry): ModelRule => {
    if (!entry || typeof entry !== 'object') throw new Error('模型路由规则必须是对象')
    const rule = entry as Record<string, unknown>
    if (!isProviderId(rule.provider) || typeof rule.model !== 'string' || !rule.model.trim())
      throw new Error('每条规则必须指定有效后端和模型')
    if (rule.stageId !== undefined && (typeof rule.stageId !== 'string' || !stageIds.includes(rule.stageId)))
      throw new Error(`未知的环节：${String(rule.stageId)}`)
    const role = typeof rule.role === 'string' ? canonicalRole(rule.role) : undefined
    if (rule.role !== undefined && (!role || !(AI_ROLES as readonly string[]).includes(role)))
      throw new Error(`未知的 AI 角色：${String(rule.role)}`)
    if (!rule.stageId && !role) throw new Error('规则至少需要指定环节或角色')
    const result: ModelRule = {
      ...(rule.stageId ? { stageId: rule.stageId as string } : {}),
      ...(role ? { role } : {}),
      provider: rule.provider,
      model: rule.model.trim(),
    }
    const key = routingKey(result)
    if (keys.has(key)) throw new Error('同一环节和角色不能配置两条规则')
    keys.add(key)
    return result
  })
  return { version: 1, rules }
}

/** 优先级由作用范围决定，与规则的数组顺序无关。 */
export function resolveTarget(
  routing: ModelRouting,
  context: ModelContext,
  fallback: ModelTarget,
  override: Partial<ModelTarget> = {},
  modelForProvider: (provider: ProviderId) => string = () => fallback.model,
): ModelTarget {
  const role = canonicalRole(context.role)
  const pair = routing.rules.find((r) => r.stageId === context.stageId && r.role === role && r.stageId && r.role)
  const stage = routing.rules.find((r) => r.stageId === context.stageId && r.stageId && !r.role)
  const byRole = routing.rules.find((r) => r.role === role && r.role && !r.stageId)
  const selected = pair ?? stage ?? byRole ?? fallback
  if (override.provider !== undefined) {
    if (!isProviderId(override.provider)) throw new Error('未知的 AI 后端')
    const model = override.model ?? modelForProvider(override.provider)
    if (!model.trim()) throw new Error('模型名称不能为空')
    return { provider: override.provider, model: model.trim() }
  }
  const model = override.model ?? selected.model
  if (!model.trim()) throw new Error('模型名称不能为空')
  return { provider: selected.provider, model: model.trim() }
}

export function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(hostname)
}

export function validateEndpointUrl(value: string, label: string, requireLoopback: boolean): string {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw new Error(`${label}必须是有效的 HTTP/HTTPS 地址`)
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
    throw new Error(`${label}必须是不含凭据、查询参数和片段的 HTTP/HTTPS 地址`)
  if (requireLoopback && !isLoopbackHost(url.hostname))
    throw new Error(`仅本机模式要求${label}为 localhost、127.0.0.1 或 ::1`)
  return url.href.replace(/\/+$/, '')
}

export function validateOllamaUrl(value: string, localOnly: boolean): string {
  return validateEndpointUrl(value, 'Ollama 地址', localOnly)
}

export function validateLocalOpenaiUrl(value: string, localOnly: boolean): string {
  return validateEndpointUrl(value, '本地 OpenAI 兼容服务地址', localOnly)
}

export function validateCustomApiUrl(value: string, label: string, allowEmpty = false): string {
  const trimmed = value.trim()
  if (!trimmed) {
    if (allowEmpty) return ''
    throw new Error(`${label}不能为空`)
  }
  return validateEndpointUrl(trimmed, label, false)
}

export function enforceLocalOnly(target: ModelTarget, localOnly: boolean): void {
  if (localOnly && !isLocalProvider(target.provider))
    throw new Error('仅本机模式已开启；该模型规则指向外部后端，请修改规则或明确允许外部 AI 服务')
}
