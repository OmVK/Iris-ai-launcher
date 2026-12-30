const ORDER = ['GEMINI', 'GROQ', 'NVIDIA', 'ONDEVICE', 'OLLAMA']

export const isNanoOnly = (backend) => backend === 'ONDEVICE'
export const isLocalOnly = (backend) => isNanoOnly(backend) || backend === 'OLLAMA'

export function explainBackendError(backend, error) {
  if (backend !== 'OLLAMA') return error
  return new Error(`Ollama did not answer (${error?.message || 'no reply'}). Nothing was sent to an online AI. Check that Ollama is running, or choose another engine in Settings.`)
}

export function pickPhotoBackend(active, { GEMINI = false, GROQ = false } = {}) {
  if (isLocalOnly(active)) return active
  if (active === 'GROQ' && GROQ) return 'GROQ'
  if (GEMINI) return 'GEMINI'
  return GROQ ? 'GROQ' : active
}

export function buildBackendChain(preferred, availability = {}) {
  if (isLocalOnly(preferred)) return [preferred]
  const candidates = ORDER.filter(b => b !== 'ONDEVICE' || availability.ONDEVICE === true)
  const viable = candidates.filter(b => availability[b] !== false)
  const base = viable.length > 0 ? viable : candidates
  if (preferred && base.includes(preferred)) {
    return [preferred, ...base.filter(b => b !== preferred)]
  }
  return base
}
