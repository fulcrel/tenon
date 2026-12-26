import type { ProviderGroup, ProviderId } from './model-types'

export interface ProviderInfo {
  id: ProviderId
  group: ProviderGroup
  label: string
  desc: string
  needsKey: boolean
  defaultModel: string
  /** 静态候选可能过时，始终允许自定义；Ollama / OpenAI 兼容端点优先从服务实时查询。 */
  models?: string[]
}

export interface EndpointPreset {
  label: string
  url: string
  modelHint: string
}

export const LOCAL_OPENAI_PRESETS: EndpointPreset[] = [
  { label: 'LM Studio', url: 'http://127.0.0.1:1234/v1', modelHint: '在 LM Studio 加载模型后可自动识别' },
  { label: 'llama.cpp / llama-server', url: 'http://127.0.0.1:8080/v1', modelHint: '默认端口 8080' },
  { label: 'vLLM', url: 'http://127.0.0.1:8000/v1', modelHint: '默认端口 8000' },
  { label: 'MLX-LM', url: 'http://127.0.0.1:8080/v1', modelHint: 'Apple Silicon 本地推理' },
]

export const CUSTOM_OPENAI_PRESETS: EndpointPreset[] = [
  { label: 'OpenAI', url: 'https://api.openai.com/v1', modelHint: '如 gpt-4.1 / gpt-5' },
  { label: 'DeepSeek', url: 'https://api.deepseek.com/v1', modelHint: '如 deepseek-chat / deepseek-reasoner' },
  { label: '通义千问 (DashScope)', url: 'https://dashscope.aliyuncs.com/compatible-mode/v1', modelHint: '如 qwen3-max / qwen-plus' },
  { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', modelHint: '如 anthropic/claude-sonnet-4' },
]

export const PROVIDER_GROUPS: { id: ProviderGroup; title: string; desc: string }[] = [
  {
    id: 'local',
    title: '本地模型',
    desc: '模型运行在你的电脑上，仅本机模式下允许使用；作品不出本机。',
  },
  {
    id: 'subscription',
    title: '本机 AI 订阅（本地 CLI）',
    desc: '直接复用本机已登录的订阅命令行工具，无需额外 API Key；需关闭「仅使用本机模型」。',
  },
  {
    id: 'api',
    title: '自定义 API',
    desc: '接入官方或第三方兼容接口，支持自定义 Base URL 与密钥；需关闭「仅使用本机模型」。',
  },
]

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'ollama',
    group: 'local',
    label: 'Ollama',
    desc: '默认连接本机 Ollama 服务。仅本机模式会核实模型属性，拒绝 Ollama 云模型及其别名。',
    needsKey: false,
    defaultModel: 'qwen3:8b',
  },
  {
    id: 'local-openai',
    group: 'local',
    label: '本地 OpenAI 兼容服务',
    desc: '接入本机运行的 LM Studio、llama.cpp、vLLM、MLX-LM 等 OpenAI 兼容推理服务。仅本机模式强制校验回环地址。',
    needsKey: false,
    defaultModel: 'local-model',
  },
  {
    id: 'claude-cli',
    group: 'subscription',
    label: 'Claude CLI',
    desc: '复用本机已登录的 Claude 订阅（Pro/Max）；调用本机 claude 命令，提示词由 Anthropic 云端处理。',
    needsKey: false,
    defaultModel: 'opus',
    models: ['opus', 'sonnet', 'haiku'],
  },
  {
    id: 'codex-cli',
    group: 'subscription',
    label: 'Codex CLI',
    desc: '复用本机已登录的 ChatGPT / Codex 订阅；调用本机 codex 命令，提示词由 OpenAI 云端处理。',
    needsKey: false,
    defaultModel: 'gpt-5-codex',
    models: ['gpt-5-codex'],
  },
  {
    id: 'gemini-cli',
    group: 'subscription',
    label: 'Gemini CLI',
    desc: '复用本机已登录的 Google / Gemini 订阅；调用本机 gemini 命令，提示词由 Google 云端处理。',
    needsKey: false,
    defaultModel: 'pro',
    models: ['pro', 'flash', 'auto', 'gemini-2.5-pro', 'gemini-2.5-flash'],
  },
  {
    id: 'openai-api',
    group: 'api',
    label: '自定义 OpenAI 兼容 API',
    desc: '支持 OpenAI、DeepSeek、通义千问、OpenRouter 或任意自建 OpenAI 兼容网关。可在下方配置 Base URL 与 API Key。',
    needsKey: true,
    defaultModel: 'gpt-4.1',
    models: ['gpt-4.1', 'gpt-4o', 'deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'anthropic-api',
    group: 'api',
    label: 'Anthropic / 兼容 API',
    desc: '直接调用 Anthropic Messages API，支持在下方配置自定义 Base URL 与 API Key（或沿用环境变量 ANTHROPIC_API_KEY）。',
    needsKey: true,
    defaultModel: 'claude-opus-5',
    models: ['claude-opus-5', 'claude-sonnet-5', 'claude-haiku-4-5-20251001'],
  },
]
