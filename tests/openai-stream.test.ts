import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extractOpenAiJson, readOpenAiChat } from '../src/lib/ai/openai-stream'

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

test('OpenAI SSE stream handles fragmentation, CRLF, reasoning fields, and think tags', async () => {
  const streamed: string[] = []
  const body = streamOf([
    ': keep-alive\r\n\r\n',
    'data: {"choices":[{"delta":{"reasoning_content":"hidden chain","content":"<thi"}}]}\r\n',
    'data: {"choices":[{"delta":{"content":"nk>secret</think>第一章"}}]}\n',
    'data: {"choices":[{"delta":{"content":"：风起"},"finish_reason":"stop"}]}\n',
    'data: [DONE]\n',
  ])
  const text = await readOpenAiChat(body, (c) => streamed.push(c))
  assert.equal(text, '第一章：风起')
  assert.equal(streamed.join(''), '第一章：风起')
})

test('OpenAI SSE stream accepts completion via finish_reason without [DONE]', async () => {
  const body = streamOf([
    'data: {"choices":[{"delta":{"content":"正文片段"}}]}\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n',
  ])
  assert.equal(await readOpenAiChat(body), '正文片段')
})

test('OpenAI SSE stream rejects truncated, errored, or unclosed reasoning responses', async () => {
  await assert.rejects(
    readOpenAiChat(streamOf(['data: {"choices":[{"delta":{"content":"截断"}}]}\n'])),
    /提前结束/,
  )
  await assert.rejects(
    readOpenAiChat(streamOf(['data: {"error":{"message":"rate limit"}}\n'])),
    /rate limit/,
  )
  await assert.rejects(
    readOpenAiChat(streamOf(['data: {"choices":[{"delta":{"content":"<think>unclosed"}}]}\ndata: [DONE]\n'])),
    /未结束/,
  )
})

test('extractOpenAiJson extracts visible content and strips think tags', () => {
  assert.equal(
    extractOpenAiJson({ choices: [{ message: { content: '<think>plan</think>\n开篇正文' } }] }),
    '开篇正文',
  )
  assert.throws(() => extractOpenAiJson({ error: { message: 'bad request' } }), /bad request/)
})
