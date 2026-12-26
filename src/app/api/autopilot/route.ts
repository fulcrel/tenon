import { NextRequest } from 'next/server'
import { DEFAULT_OPTS, autopilot, isComplete, preflight, type AutopilotOpts } from '@/lib/ai/autopilot'
import { experimentalAutopilotEnabled } from '@/lib/ai/model-settings'
import type { ProviderId } from '@/lib/ai/provider'

// 自主续写可能连跑很多章，给足时长
export const maxDuration = 3600
export const dynamic = 'force-dynamic'

/** GET：只做前置体检，不跑模型。界面进来先问一次「现在能不能开」 */
export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get('projectId')
  if (!projectId) return Response.json({ error: '缺少 projectId' }, { status: 400 })
  const pre = preflight(projectId)
  const done = isComplete(projectId)
  return Response.json({
    enabled: experimentalAutopilotEnabled(),
    ok: pre.ok,
    reasons: pre.reasons,
    pending: pre.pending.filter((c) => !c.body?.trim()).length,
    planned: pre.pending.length,
    complete: done.complete,
    completeDetail: done.detail,
  })
}

export async function POST(req: NextRequest) {
  if (!experimentalAutopilotEnabled()) {
    return Response.json(
      { error: '「自主续写」为实验性功能，默认关闭；请先在「设置 → 高级与实验性设置」中开启。' },
      { status: 403 },
    )
  }
  const body = (await req.json()) as {
    projectId: string
    opts?: Partial<AutopilotOpts>
    provider?: ProviderId
  }
  const opts: AutopilotOpts = { ...DEFAULT_OPTS, ...(body.opts ?? {}) }
  const encoder = new TextEncoder()
  const ac = new AbortController()
  // 本机服务没有托管平台替它执行 maxDuration，显式执行原有一小时总预算。
  const signal = AbortSignal.any([req.signal, ac.signal, AbortSignal.timeout(maxDuration * 1000)])

  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`))
        } catch {
          /* 流已关闭 */
        }
      }
      try {
        for await (const ev of autopilot(body.projectId, opts, signal, body.provider)) send(ev)
      } catch (e) {
        send({ t: 'error', no: null, msg: (e as Error).message })
      } finally {
        try {
          controller.close()
        } catch {
          /* 已关闭 */
        }
      }
    },
    cancel() {
      ac.abort()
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
