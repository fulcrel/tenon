import { NextRequest } from 'next/server'
import { buildArchitectPrompt, buildChapterPrompt, buildStagePrompt, type PipelineRole } from '@/lib/ai/prompts'
import { runAI, type ProviderId } from '@/lib/ai/provider'
import { targetFor } from '@/lib/ai/model-settings'
import { chapterStage } from '@/lib/ai/model-types'
import { aiRuns } from '@/lib/repo'

export const maxDuration = 900
export const dynamic = 'force-dynamic'

interface Body {
  kind: 'stage' | 'chapter' | 'architect'
  projectId: string
  stageId?: string
  actionId?: string
  chapterId?: string
  volumeId?: string
  role?: PipelineRole
  extra?: string
  provider?: ProviderId
  model?: string
  /** 只要提示词，不跑模型——给"复制到 Claude Code 外部执行"用 */
  preview?: boolean
}

function spec(b: Body) {
  if (b.kind === 'chapter') return buildChapterPrompt(b.projectId, b.chapterId!, b.role ?? '写手', b.extra)
  if (b.kind === 'architect') return buildArchitectPrompt(b.projectId, b.volumeId!)
  return buildStagePrompt(b.projectId, b.stageId!, b.actionId!)
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as Body
  let s
  try {
    s = spec(body)
  } catch (e) {
    return Response.json({ error: `装配提示词失败：${(e as Error).message}` }, { status: 400 })
  }

  if (body.preview) {
    let target
    let routingError
    try {
      target = targetFor({ stageId: body.kind === 'chapter' ? chapterStage(body.role ?? '写手') : body.kind === 'architect' ? 'f4-beats' : body.stageId, role: s.role }, { provider: body.provider, model: body.model })
    } catch (e) { routingError = (e as Error).message }
    return Response.json({
      role: s.role,
      system: s.system,
      prompt: s.prompt,
      provider: target?.provider,
      model: target?.model,
      routingError,
    })
  }

  let target
  try {
    target = targetFor({ stageId: body.kind === 'chapter' ? chapterStage(body.role ?? '写手') : body.kind === 'architect' ? 'f4-beats' : body.stageId, role: s.role }, { provider: body.provider, model: body.model })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
  const { provider, model } = target
  const encoder = new TextEncoder()
  const t0 = Date.now()

  const stream = new ReadableStream({
    async start(controller) {
      // 客户端提前断开后 enqueue 会抛，吞掉即可——留痕在下面照写
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
        } catch {
          /* 流已关闭 */
        }
      }

      send('meta', { role: s.role, provider, model })

      try {
        const res = await runAI(s.prompt, {
          system: s.system,
          provider,
          model,
          onChunk: (t) => send('chunk', t),
          signal: req.signal,
        })
        aiRuns.log({
          project_id: body.projectId,
          stage_id: body.stageId ?? body.chapterId ?? null,
          role: s.role,
          provider: res.provider,
          model: res.model,
          prompt: s.prompt,
          output: res.text,
          ms: res.ms,
        })
        send('done', { text: res.text, ms: res.ms })
      } catch (e) {
        const msg = (e as Error).message
        aiRuns.log({
          project_id: body.projectId,
          stage_id: body.stageId ?? body.chapterId ?? null,
          role: s.role,
          provider,
          model,
          prompt: s.prompt,
          output: msg,
          ok: false,
          ms: Date.now() - t0,
        })
        send('error', msg)
      }
      try {
        controller.close()
      } catch {
        /* 已关闭 */
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
