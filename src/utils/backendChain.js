const ORDER = ['GEMINI', 'GROQ', 'NVIDIA', 'ONDEVICE']

export const isNanoOnly = (backend) => backend === 'ONDEVICE'
export const currentBackend = (saved) => (saved === 'OLLAMA' ? 'ONDEVICE' : saved)

export function pickPhotoBackend(active, { GEMINI = false, GROQ = false } = {}) {
  if (isNanoOnly(active)) return active
  if (active === 'GROQ' && GROQ) return 'GROQ'
  if (GEMINI) return 'GEMINI'
  return GROQ ? 'GROQ' : active
}

export function buildBackendChain(preferred, availability = {}) {
  if (isNanoOnly(preferred)) return [preferred]
  const candidates = ORDER.filter(b => b !== 'ONDEVICE' || availability.ONDEVICE === true)
  const viable = candidates.filter(b => availability[b] !== false)
  const base = viable.length > 0 ? viable : candidates
  if (preferred && base.includes(preferred)) {
    return [preferred, ...base.filter(b => b !== preferred)]
  }
  return base
}
