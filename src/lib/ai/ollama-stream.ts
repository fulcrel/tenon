/** 流式清理思考段。保留可能被下一分片补齐的标签，避免推理内容落入作品。 */
export function thinkFilter() {
  let pending = ''
  let thinking = false
  return {
    push(chunk: string): string {
      pending += chunk
      let output = ''
      for (;;) {
        const marker = thinking ? '</think>' : '<think>'
        const index = pending.indexOf(marker)
        if (index >= 0) {
          if (!thinking) output += pending.slice(0, index)
          pending = pending.slice(index + marker.length)
          thinking = !thinking
          continue
        }
        let held = 0
        for (let size = 1; size < marker.length; size++)
          if (pending.endsWith(marker.slice(0, size))) held = size
        if (!thinking) output += pending.slice(0, pending.length - held)
        pending = held ? pending.slice(-held) : ''
        return output
      }
    },
    finish(): string {
      if (thinking) throw new Error('Ollama 的思考段未结束，未采纳不完整输出')
      const output = pending
      pending = ''
      return output
    },
  }
}

export async function readOllamaChat(body: ReadableStream<Uint8Array>, onChunk?: (text: string) => void): Promise<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const filter = thinkFilter()
  let buffer = ''
  let output = ''
  let complete = false
  const emit = (text: string) => { if (text) { output += text; onChunk?.(text) } }
  const record = (line: string) => {
    if (!line.trim()) return
    const value = JSON.parse(line) as { message?: { content?: string }; error?: string; done?: boolean }
    if (value.error) throw new Error(`Ollama：${value.error}`)
    if (value.message?.content) emit(filter.push(value.message.content))
    if (value.done) complete = true
  }
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) record(line)
      if (done) break
    }
    if (buffer.trim()) record(buffer)
    if (!complete) throw new Error('Ollama 流式响应提前结束，未采纳不完整输出')
    emit(filter.finish())
    return output.trimStart()
  } finally {
    // 取消已报错的读取器不应覆盖原始错误。
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
