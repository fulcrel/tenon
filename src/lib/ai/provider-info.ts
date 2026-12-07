import type { ProviderId } from './model-types'

export interface ProviderInfo {
  id: ProviderId
  label: string
  desc: string
  needsKey: boolean
  defaultModel: string
  /** 静态候选可能过时，始终允许自定义；Ollama 的清单从服务获取。 */
  models?: string[]
}

export const PROVIDERS: ProviderInfo[] = [
  { id: 'ollama', label: 'Ollama', desc: '默认连接本机模型服务。仅本机模式会核实模型属性，拒绝 Ollama 的云模型及其别名。', needsKey: false, defaultModel: 'qwen3:8b' },
  { id: 'claude-cli', label: 'Claude CLI', desc: '调用本机 claude 命令；提示词交给对应云端服务，需要先安装并登录。', needsKey: false, defaultModel: 'opus', models: ['opus', 'sonnet', 'haiku'] },
  { id: 'anthropic-api', label: 'Anthropic API', desc: '直接调用云端 Messages API，需要 ANTHROPIC_API_KEY。', needsKey: true, defaultModel: 'claude-opus-5', models: ['claude-opus-5', 'claude-sonnet-5', 'claude-haiku-4-5-20251001'] },
  { id: 'codex-cli', label: 'Codex CLI', desc: '调用本机 codex 命令；提示词交给对应云端服务，需要先安装并登录。', needsKey: false, defaultModel: 'gpt-5-codex', models: ['gpt-5-codex'] },
]
