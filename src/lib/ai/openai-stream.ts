import { thinkFilter } from './ollama-stream'

interface OpenAiChunk {
  error?: string | { message?: string }
  choices?: {
    delta?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null }
    message?: { content?: string | null }
    finish_reason?: string | null
  }[]
}

function errorMessage(err: OpenAiChunk['error']): string | null {
  if (!err) return null
  if (typeof err === 'string') return err
  return err.message ?? JSON.stringify(err)
}

export function extractOpenAiJson(payload: unknown): string {
  if (!payload || typeof payload !== 'object') throw new Error('OpenAI 兼容服务返回了无效响应')
  const data = payload as OpenAiChunk
  const err = errorMessage(data.error)
  if (err) throw new Error(`API 返回错误：${err}`)
  const content = data.choices?.[0]?.message?.content
  if (typeof content !== 'string') throw new Error('OpenAI 兼容服务未返回文本内容')
  const filter = thinkFilter()
  const visible = filter.push(content) + filter.finish()
  return visible.trimStart()
}

export async function readOpenAiChat(
  body: ReadableStream<Uint8Array>,
  onChunk?: (text: string) => void,
): Promise<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const filter = thinkFilter()
  let buffer = ''
  let output = ''
  let complete = false

  const emit = (text: string) => {
    if (text) {
      output += text
      onChunk?.(text)
    }
  }

  const handleLine = (rawLine: string) => {
    const line = rawLine.trim()
    if (!line || line.startsWith(':')) return
    let dataText = line
    if (line.startsWith('data:')) {
      dataText = line.slice(5).trim()
    } else if (!line.startsWith('{')) {
      return
    }
    if (!dataText) return
    if (dataText === '[DONE]') {
      complete = true
      return
    }
    const payload = JSON.parse(dataText) as OpenAiChunk
    const err = errorMessage(payload.error)
    if (err) throw new Error(`API 返回错误：${err}`)
    const choice = payload.choices?.[0]
    if (!choice) return
    const delta = choice.delta?.content ?? choice.message?.content
    if (typeof delta === 'string' && delta) emit(filter.push(delta))
    if (choice.finish_reason) complete = true
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) handleLine(line)
      if (done) break
    }
    if (buffer.trim()) handleLine(buffer)
    if (!complete) throw new Error('OpenAI 兼容流式响应提前结束，未采纳不完整输出')
    emit(filter.finish())
    return output.trimStart()
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
