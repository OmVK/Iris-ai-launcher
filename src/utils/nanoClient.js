import { fitNanoPrompt, NANO_INPUT_TOKENS, NANO_OUTPUT_TOKENS } from './nanoPrompt.js'

const TIMEOUT_MS = 90000
const BUSY_WAIT_MS = 2500
const PHOTO_TOKENS = 700

export const NANO_STATUS_TEXT = {
  available: 'Ready on this phone',
  downloadable: 'Needs a download first',
  downloading: 'Downloading',
  unavailable: 'Not available on this phone',
}

const NOT_READY = {
  downloadable: 'Gemini Nano is not downloaded yet. Open Settings > IRIS Home & AI Assistant, choose Gemini Nano and tap Download.',
  downloading: 'Gemini Nano is still downloading. Try again when it is finished.',
  unavailable: 'Gemini Nano is not available on this phone. Choose another AI engine in Settings > IRIS Home & AI Assistant.',
}

function abortError() {
  const error = new Error('Stopped')
  error.name = 'AbortError'
  return error
}

function runOnce(nano, request, signal, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError())
      return
    }
    let timer = null
    const finish = (settle, value) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      settle(value)
    }
    const stop = (error) => {
      Promise.resolve(nano.cancel()).catch(() => {})
      finish(reject, error)
    }
    const onAbort = () => stop(abortError())
    timer = setTimeout(() => stop(new Error('Gemini Nano took too long. Try a shorter question.')), timeoutMs)
    signal?.addEventListener('abort', onAbort, { once: true })
    nano.generateText(request).then(v => finish(resolve, v), e => finish(reject, e))
  })
}

export async function askNano(nano, { system, prompt, history, memories, context, image, signal, temperature = 0.7, maxTokens = NANO_OUTPUT_TOKENS, timeoutMs = TIMEOUT_MS, busyWaitMs = BUSY_WAIT_MS }) {
  const { status, error } = await nano.getStatus()
  if (status !== 'available') throw new Error(status === 'unavailable' && error ? error : NOT_READY[status] || NOT_READY.unavailable)

  let budget = image ? NANO_INPUT_TOKENS - PHOTO_TOKENS : NANO_INPUT_TOKENS
  let waited = false
  for (;;) {
    const fitted = fitNanoPrompt({ system, prompt, history, memories, context, budget })
    try {
      const result = await runOnce(nano, { prompt: fitted.prompt, systemInstruction: system, temperature, maxTokens, ...(image && { image }) }, signal, timeoutMs)
      return { text: result.text, shortened: fitted.shortened, truncated: Boolean(result.truncated) }
    } catch (e) {
      if (e?.code === 'TOO_LARGE' && budget > NANO_INPUT_TOKENS / 3) {
        budget = Math.floor(budget / 2)
      } else if (e?.code === 'BUSY' && !waited) {
        waited = true
        await new Promise(r => setTimeout(r, busyWaitMs))
      } else {
        throw e
      }
    }
  }
}

export function withNanoNotes({ text, shortened, truncated }) {
  const notes = []
  if (shortened) notes.push('Your text was too long for Gemini Nano, so it only read the first part.')
  if (truncated) notes.push('The answer reached Gemini Nano\'s length limit.')
  return notes.length ? `${text}\n\n_${notes.join(' ')}_` : text
}
