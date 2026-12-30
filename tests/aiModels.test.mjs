import test from 'node:test'
import assert from 'node:assert/strict'
import { automaticModels, buildCatalog, stripThinking, tryOrder } from '../src/utils/modelCatalog.js'
import { explainAIError, pickFailure, readAIError, tryModels } from '../src/utils/aiErrors.js'

const reply = (status, body) => ({ ok: status === 200, status, text: async () => JSON.stringify(body) })
const gemini = (...names) => names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] }))

test('Gemini follows the newest everyday model, also ones that do not exist yet', () => {
  const { ids } = buildCatalog('GEMINI', gemini('gemini-3.8-flash', 'gemini-9.2-flash', 'gemini-10-flash-preview', 'gemini-4-carbon', 'gemini-3.1-flash-image', 'gemini-3.8-flash-tts', 'gemini-3.8-live'))
  assert.equal(ids[0], 'gemini-9.2-flash')
  assert.ok(ids.includes('gemini-4-carbon'))
  assert.ok(!ids.some((id) => /image|tts|live/.test(id)))
  assert.ok(!automaticModels('GEMINI', ids).includes('gemini-4-carbon'))
})

test('Gemini still works before a list was loaded or if the Flash line ends', () => {
  assert.deepEqual(automaticModels('GEMINI', []), ['gemini-flash-latest', 'gemini-flash-lite-latest'])
  assert.deepEqual(automaticModels('GEMINI', ['gemini-12-neon']), ['gemini-12-neon'])
})

test('Groq and NVIDIA skip models that cannot chat', () => {
  const groq = buildCatalog('GROQ', [{ id: 'whisper-large-v3' }, { id: 'openai/gpt-oss-safeguard-20b' }, { id: 'openai/gpt-oss-120b', created: 1754408224 }, { id: 'qwen/qwen3.8-27b', created: 1787000000 }])
  assert.deepEqual([...groq.ids].sort(), ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'])
  const nvidia = buildCatalog('NVIDIA', ['nvidia/embed-qa-4', 'nvidia/nvclip', 'nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3.5-super-vl-120b-a12b'].map((id) => ({ id })))
  assert.equal(nvidia.ids[0], 'nvidia/nemotron-3.5-lightning-30b-a3b')
  assert.equal(nvidia.ids.length, 3)
  assert.equal(nvidia.photo[0], 'nvidia/nemotron-3.5-super-vl-120b-a12b')
})

test('models that failed recently are tried last', () => {
  const order = tryOrder({ provider: 'GROQ', ids: ['a', 'b', 'c'], current: 'a', aside: { 'GROQ:a': 200, 'GROQ:b': 50 }, now: 100 })
  assert.deepEqual(order, ['b', 'c', 'a'])
})

test('a shut down model is skipped and the next one answers', async () => {
  const send = async (m) => (m === 'old' ? reply(410, { detail: 'reached its end of life' }) : reply(200, {}))
  const { model, failed } = await tryModels({ provider: 'NVIDIA', models: ['old', 'new'], send })
  assert.equal(model, 'new')
  assert.equal(failed[0].error.kind, 'model')
})

test('an expired key stops at once with a clear message', async () => {
  let calls = 0
  const send = async () => { calls++; return reply(400, { error: { message: 'API key expired. Please renew the API key.' } }) }
  const { res, failed } = await tryModels({ provider: 'GEMINI', models: ['a', 'b', 'c'], send })
  assert.equal(res, null)
  assert.equal(calls, 1)
  assert.equal(failed[0].error.message, 'Your Gemini key has expired. Replace it with a new one.')
})

test('real refusals of each service are read as key problems', async () => {
  for (const [provider, status, body] of [
    ['GEMINI', 400, { error: { message: 'API key not valid. Please pass a valid API key.' } }],
    ['GEMINI', 401, { error: { message: 'API key not valid. Please pass a valid API key.' } }],
    ['GROQ', 401, { error: { message: 'Invalid API Key', code: 'invalid_api_key' } }],
    ['NVIDIA', 403, { status: 403, title: 'Forbidden', detail: 'Authorization failed' }],
  ]) assert.equal((await readAIError(provider, reply(status, body))).kind, 'key')
  for (const [status, message, kind] of [[429, 'Quota exceeded', 'quota'], [404, 'model not found', 'model'], [503, 'overloaded', 'busy'], [400, 'image input is not supported', 'other']]) {
    assert.equal(explainAIError('GROQ', status, message).kind, kind)
  }
})

test('a key problem is never hidden behind another error', () => {
  const key = explainAIError('GEMINI', 400, 'API key expired')
  assert.equal(pickFailure([explainAIError('NVIDIA', 500), key]), key)
  assert.match(pickFailure([key, explainAIError('GROQ', 401)]).message, /Gemini key has expired.*Groq did not accept/)
})

test('thinking text is not shown', () => {
  assert.equal(stripThinking('<think>hmm</think>\nHi'), 'Hi')
  assert.equal(stripThinking('Hi <think>still going'), 'Hi ')
})
