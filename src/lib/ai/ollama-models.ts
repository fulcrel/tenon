import { ollamaBase } from './model-settings'

export interface OllamaModelInfo {
  remote_host?: string
  remote_model?: string
  details?: { format?: string }
  model_info?: Record<string, unknown>
}

export function remoteOllamaModel(info: OllamaModelInfo): boolean {
  return Boolean(info.remote_host?.trim() || info.remote_model?.trim())
}

/** 只查询模型元数据，不发送系统提示词、作品设定或正文。 */
export async function inspectOllamaModel(model: string, signal?: AbortSignal): Promise<OllamaModelInfo> {
  const deadline = AbortSignal.timeout(3000)
  const response = await fetch(`${ollamaBase()}/api/show`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
    body: JSON.stringify({ model }), signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
  })
  if (!response.ok) throw new Error(response.status === 404 ? `Ollama 中没有模型「${model}」，请先下载模型` : `无法核实 Ollama 模型信息：${response.status}`)
  const info = await response.json() as OllamaModelInfo
  if (!info || typeof info !== 'object' || Array.isArray(info)) throw new Error('Ollama 返回了无效的模型信息')
  for (const field of ['remote_host', 'remote_model'] as const)
    if (info[field] !== undefined && typeof info[field] !== 'string') throw new Error('Ollama 返回了无效的远端模型属性')
  const details = info.details && typeof info.details === 'object' && !Array.isArray(info.details)
  const modelInfo = info.model_info && typeof info.model_info === 'object' && !Array.isArray(info.model_info)
  if (!remoteOllamaModel(info) && !((details && typeof info.details?.format === 'string' && info.details.format.trim()) || (modelInfo && Object.keys(info.model_info!).length)))
    throw new Error('Ollama 模型信息不足，未向模型发送作品内容')
  return info
}

export async function requireLocalOllamaModel(model: string, signal?: AbortSignal): Promise<void> {
  if (remoteOllamaModel(await inspectOllamaModel(model, signal))) throw new Error('该 Ollama 模型由远端服务运行；仅本机模式已拦截，未发送作品内容')
}
