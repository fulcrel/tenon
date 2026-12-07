/** 客户端与服务端共用的模型配置，不引入数据库或 Node 模块。 */
export const PROVIDER_IDS = ['ollama', 'claude-cli', 'codex-cli', 'anthropic-api'] as const
export type ProviderId = (typeof PROVIDER_IDS)[number]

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

export interface AiSettings {
  provider: ProviderId
  models: Record<ProviderId, string>
  localOnly: boolean
  ollamaUrl: string
  routing: ModelRouting
}

export const EMPTY_ROUTING: ModelRouting = { version: 1, rules: [] }

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDER_IDS as readonly string[]).includes(value)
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

export function validateOllamaUrl(value: string, localOnly: boolean): string {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
    throw new Error('Ollama 地址必须是不含凭据、查询参数和片段的 HTTP/HTTPS 地址')
  const local = url.hostname === 'localhost' || url.hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(url.hostname)
  if (localOnly && !local) throw new Error('仅本机模式要求 Ollama 地址为 localhost、127.0.0.1 或 ::1')
  return url.href.replace(/\/+$/, '')
}

export function enforceLocalOnly(target: ModelTarget, localOnly: boolean): void {
  if (localOnly && target.provider !== 'ollama')
    throw new Error('仅本机模式已开启；该模型规则指向外部后端，请修改规则或明确允许外部 AI 服务')
}
