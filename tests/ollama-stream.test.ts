import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readOllamaChat, thinkFilter } from '../src/lib/ai/ollama-stream'

test('reasoning markers are filtered at every possible chunk boundary', () => {
  const text = 'before<think>private reasoning</think>after'
  for (let split = 1; split < text.length; split++) {
    const filter = thinkFilter()
    assert.equal(filter.push(text.slice(0, split)) + filter.push(text.slice(split)) + filter.finish(), 'beforeafter')
  }
})

function stream(parts: string[]) {
  const encoder = new TextEncoder()
  return new ReadableStream<Uint8Array>({ start(controller) { for (const part of parts) controller.enqueue(encoder.encode(part)); controller.close() } })
}

test('chat accepts network fragmentation and a final record without a newline', async () => {
  const wire = JSON.stringify({ message: { content: 'test-output' } }) + '\n' + JSON.stringify({ done: true })
  const chunks: string[] = []
  assert.equal(await readOllamaChat(stream([wire.slice(0, 8), wire.slice(8)]), (value) => chunks.push(value)), 'test-output')
  assert.equal(chunks.join(''), 'test-output')
})

test('malformed, failed, truncated, and unfinished reasoning responses are rejected', async () => {
  for (const wire of ['{invalid}\n', JSON.stringify({ error: 'test error' }), JSON.stringify({ message: { content: 'partial test output' } }), JSON.stringify({ message: { content: '<think>unfinished' }, done: true })])
    await assert.rejects(readOllamaChat(stream([wire])))
})
