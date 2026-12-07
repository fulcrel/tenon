import { localOnly } from '@/lib/ai/model-settings'
import { inspectOllamaModel, remoteOllamaModel } from '@/lib/ai/ollama-models'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const model = new URL(request.url).searchParams.get('model')?.trim()
  if (!model) return Response.json({ error: '缺少模型名称' }, { status: 400 })
  try {
    const info = await inspectOllamaModel(model, request.signal)
    const remote = remoteOllamaModel(info)
    if (localOnly() && remote) return Response.json({ error: 'Ollama 已登记云模型；仅本机模式不会使用它，请选择可在本机运行的模型' }, { status: 400 })
    return Response.json({ model, remote, format: info.details?.format })
  } catch (e) { return Response.json({ error: (e as Error).message }, { status: 502 }) }
}
