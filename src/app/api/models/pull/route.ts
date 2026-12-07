import { ollamaBase } from '@/lib/ai/model-settings'

export const dynamic = 'force-dynamic'
export const maxDuration = 900

/** 仅下载用户明确填写的模型，不携带任何作品数据。 */
export async function POST(request: Request) {
  try {
    const { model } = await request.json() as { model?: unknown }
    if (typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/@-]*$/.test(model.trim()))
      return Response.json({ error: '请填写有效的 Ollama 模型名称' }, { status: 400 })
    const response = await fetch(`${ollamaBase()}/api/pull`, {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model.trim(), stream: true }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(900_000)]),
    })
    if (!response.ok) return Response.json({ error: `Ollama 模型下载失败：${response.status}` }, { status: 502 })
    return new Response(response.body, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache' } })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 })
  }
}
