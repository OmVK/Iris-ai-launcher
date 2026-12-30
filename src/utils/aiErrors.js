export const PROVIDER_NAMES = { GEMINI: 'Gemini', GROQ: 'Groq', NVIDIA: 'NVIDIA' }

const KEY_TROUBLE = /expired|renew|invalid|not valid|not found|leaked|blocked|disabled|revoked|missing|incorrect|unsupported/i
const MODEL_GONE = /discontinued|deprecated|decommission|no longer (available|supported)|not found|retired|end of life|does not exist|shut ?down/i

export class AIError extends Error {
  constructor(provider, kind, message, status = 0) {
    super(message)
    this.name = 'AIError'
    this.provider = provider
    this.kind = kind
    this.status = status
  }
}

function kindOf(provider, status, message) {
  if (status === 401 || (provider === 'NVIDIA' && status === 403)) return 'key'
  if (/api[ _-]?key/i.test(message) && KEY_TROUBLE.test(message)) return 'key'
  if (status === 403 && /authorization failed|unauthenticated|unauthorized|requests to this api/i.test(message)) return 'key'
  if (status === 429 || status === 402 || /quota|rate limit|credits/i.test(message)) return 'quota'
  if (status === 404 || status === 410 || MODEL_GONE.test(message)) return 'model'
  if (status >= 500 || status === 408) return 'busy'
  return 'other'
}

function textOf(provider, kind, status, message) {
  const name = PROVIDER_NAMES[provider] || provider
  if (kind === 'key') {
    if (/expired|renew/i.test(message)) return `Your ${name} key has expired. Replace it with a new one.`
    if (/leaked|blocked|disabled|revoked/i.test(message)) return `${name} has blocked this key. Replace it with a new one.`
    const wait = provider === 'GEMINI' && status === 401 ? ' A brand new key can need a minute before it works.' : ''
    return `${name} did not accept your key. Check it or replace it with a new one.${wait}`
  }
  if (kind === 'quota') return `Your ${name} limit is used up for now. Try again later or choose another AI.`
  if (kind === 'model') return `${name} has no working model for this right now. Try again later.`
  if (kind === 'busy') return `${name} is busy right now. Try again in a moment.`
  return `${name} could not answer: ${message || `HTTP ${status}`}`
}

export function explainAIError(provider, status, message = '') {
  const kind = kindOf(provider, status, message)
  return new AIError(provider, kind, textOf(provider, kind, status, message), status)
}

export async function readAIError(provider, res) {
  let message = ''
  try {
    const raw = await res.text()
    message = raw.slice(0, 300)
    const data = JSON.parse(raw)
    const body = Array.isArray(data) ? data[0] : data
    message = body?.error?.message || body?.detail || body?.message || body?.title || (typeof body?.error === 'string' ? body.error : '')
  } catch {}
  return explainAIError(provider, res.status, String(message || ''))
}

export function pickFailure(errors) {
  const known = errors.filter(Boolean)
  const keys = known.filter((e) => e.kind === 'key')
  if (keys.length > 1) return new AIError(keys[0].provider, 'key', [...new Set(keys.map((e) => e.message))].join(' '), keys[0].status)
  return keys[0] || known.find((e) => e.kind === 'quota') || known[0] || null
}

export async function tryModels({ provider, models, send, maxTries = 5 }) {
  const failed = []
  for (const model of models.slice(0, maxTries)) {
    const res = await send(model)
    if (res.ok) return { res, model, failed }
    const error = await readAIError(provider, res)
    failed.push({ model, error })
    if (error.kind === 'key') break
  }
  return { res: null, model: '', failed }
}
