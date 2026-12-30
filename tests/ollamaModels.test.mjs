import test from 'node:test'
import assert from 'node:assert/strict'
import { PHONE_MODELS, formatSize, isInstalled, readPull, suggestedModel, withTag } from '../src/utils/ollamaModels.js'

const stream = (...chunks) => new ReadableStream({
  start(c) { chunks.forEach(x => c.enqueue(new TextEncoder().encode(x))); c.close() }
})

test('only phone-sized models are offered', () => {
  for (const m of PHONE_MODELS) assert.ok(m.size < 4e9, m.id)
  assert.equal(suggestedModel(8), 'llama3.2:3b')
  assert.equal(suggestedModel(2), 'gemma3:1b')
  assert.ok(suggestedModel(undefined))
})

test('sizes and names match what Ollama reports', () => {
  assert.equal(formatSize(3338801804), '3.3 GB')
  assert.equal(formatSize(815319791), '815 MB')
  assert.equal(formatSize(undefined), '')
  assert.equal(withTag(' mistral '), 'mistral:latest')
  assert.equal(withTag('hf.co/a/b:Q4'), 'hf.co/a/b:Q4')
  assert.equal(isInstalled([{ name: 'gemma3:4b' }], 'gemma3:4b'), true)
  assert.equal(isInstalled([{ name: 'gemma3:4b' }], 'gemma3:1b'), false)
})

test('a download only counts when Ollama says it succeeded', async () => {
  const seen = []
  await readPull(stream('{"status":"pulling","completed":5,"to', 'tal":10}\n{"status":"success"}'), p => seen.push(p))
  assert.deepEqual(seen[0], { status: 'pulling', done: 5, total: 10 })
  await assert.rejects(readPull(stream('{"error":"pull model manifest: file does not exist"}\n'), () => {}), /was not found/)
  await assert.rejects(readPull(stream('{"status":"pulling","completed":5,"total":10}\n'), () => {}), /stopped before/)
})
