import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNanoSystem, clipToTokens, estimateTokens, fitNanoPrompt, NANO_INPUT_TOKENS } from '../src/utils/nanoPrompt.js'
import { buildBackendChain, explainBackendError, pickPhotoBackend } from '../src/utils/backendChain.js'
import { askNano, withNanoNotes } from '../src/utils/nanoClient.js'

const ready = (generateText, extra = {}) => ({
  getStatus: async () => ({ status: 'available' }),
  cancel: async () => {},
  generateText,
  ...extra,
})
const failure = (code) => Object.assign(new Error(code), { code })

test('choosing Gemini Nano never adds an online AI', () => {
  assert.deepEqual(buildBackendChain('ONDEVICE', { GEMINI: true, GROQ: true, ONDEVICE: false }), ['ONDEVICE'])
})

test('other engines only fall back to Gemini Nano when it is ready', () => {
  assert.ok(!buildBackendChain('GEMINI', {}).includes('ONDEVICE'))
  assert.deepEqual(buildBackendChain('GROQ', { ONDEVICE: true, OLLAMA: false }), ['GROQ', 'GEMINI', 'NVIDIA', 'ONDEVICE'])
})

test('everything sent stays inside the limit', () => {
  const system = buildNanoSystem()
  for (const text of ['word '.repeat(9000), 'नमस्ते '.repeat(4000), '😀'.repeat(6000)]) {
    const { prompt, shortened } = fitNanoPrompt({
      system,
      prompt: text,
      history: Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text })),
      memories: Array.from({ length: 40 }, () => 'Likes tea and long walks'),
      context: text,
    })
    assert.ok(shortened)
    assert.ok(estimateTokens(system) + estimateTokens(prompt) <= NANO_INPUT_TOKENS)
  }
})

test('keeps the whole question and the newest turns first', () => {
  const history = Array.from({ length: 60 }, (_, i) => ({ role: 'user', text: `turn ${i} ${'x'.repeat(400)}` }))
  const { prompt, shortened } = fitNanoPrompt({ prompt: 'What about it?', history })
  assert.equal(shortened, false)
  assert.ok(prompt.includes('What about it?'))
  assert.ok(prompt.includes('turn 59 '))
  assert.ok(!prompt.includes('turn 0 '))
})

test('leaves earlier error messages out', () => {
  const { prompt } = fitNanoPrompt({ prompt: 'hi', history: [{ role: 'assistant', text: '⚠️ **Engine Alert**: failed' }] })
  assert.equal(prompt, 'hi')
})

test('clipping does not split an emoji', () => {
  assert.equal(clipToTokens('😀😀😀', 2), '😀😀')
})

test('explains what to do when the model is not downloaded', async () => {
  let asked = false
  const nano = ready(async () => { asked = true }, { getStatus: async () => ({ status: 'downloadable' }) })
  await assert.rejects(askNano(nano, { prompt: 'hi' }), /tap Download/)
  assert.equal(asked, false)
})

test('sends a shorter prompt when the phone says it is too long', async () => {
  const sizes = []
  const nano = ready(async ({ prompt }) => {
    sizes.push(prompt.length)
    if (sizes.length < 2) throw failure('TOO_LARGE')
    return { text: 'ok' }
  })
  const answer = await askNano(nano, { prompt: 'word '.repeat(3000) })
  assert.equal(answer.text, 'ok')
  assert.ok(sizes[1] < sizes[0])
  assert.match(withNanoNotes(answer), /only read the first part/)
})

test('gives up when the text never fits', async () => {
  let calls = 0
  const nano = ready(async () => { calls++; throw failure('TOO_LARGE') })
  await assert.rejects(askNano(nano, { prompt: 'word '.repeat(3000) }))
  assert.ok(calls <= 4)
})

test('retries once when the model is busy', async () => {
  let calls = 0
  const nano = ready(async () => { calls++; throw failure('BUSY') })
  await assert.rejects(askNano(nano, { prompt: 'hi', busyWaitMs: 1 }), /BUSY/)
  assert.equal(calls, 2)
})

test('Stop and the time limit cancel the model', async () => {
  let cancelled = 0
  const nano = ready(() => new Promise(() => {}), { cancel: async () => { cancelled++ } })
  const controller = new AbortController()
  const pending = askNano(nano, { prompt: 'hi', signal: controller.signal })
  setTimeout(() => controller.abort(), 5)
  await assert.rejects(pending, { name: 'AbortError' })
  await assert.rejects(askNano(nano, { prompt: 'hi', timeoutMs: 5 }), /too long/)
  assert.equal(cancelled, 2)
})

test('a photo stays on the phone with Gemini Nano, even when online keys are saved', () => {
  assert.equal(pickPhotoBackend('ONDEVICE', { GEMINI: true, GROQ: true }), 'ONDEVICE')
  assert.equal(pickPhotoBackend('GROQ', { GEMINI: true, GROQ: true }), 'GROQ')
  assert.equal(pickPhotoBackend('OLLAMA', { GEMINI: true, GROQ: true }), 'OLLAMA')
  assert.equal(pickPhotoBackend('GEMINI', { GROQ: true }), 'GROQ')
  assert.equal(pickPhotoBackend('NVIDIA', {}), 'NVIDIA')
})

test('a photo is handed to Gemini Nano with less room for text', async () => {
  const sent = []
  const nano = ready(async (request) => { sent.push(request); return { text: 'a cat' } })
  await askNano(nano, { system: 's', prompt: 'word '.repeat(9000), image: 'QUJD' })
  await askNano(nano, { system: 's', prompt: 'word '.repeat(9000) })
  assert.equal(sent[0].image, 'QUJD')
  assert.ok(!('image' in sent[1]))
  assert.ok(estimateTokens(sent[0].prompt) < estimateTokens(sent[1].prompt) - 400)
})

test('Ollama never falls back to an online AI', () => {
  assert.deepEqual(buildBackendChain('OLLAMA', { GEMINI: true, GROQ: true, NVIDIA: true, OLLAMA: false }), ['OLLAMA'])
  assert.match(explainBackendError('OLLAMA', new Error('Failed to fetch')).message, /Nothing was sent to an online AI/)
  const other = new Error('Gemini HTTP 500')
  assert.equal(explainBackendError('GEMINI', other), other)
})
