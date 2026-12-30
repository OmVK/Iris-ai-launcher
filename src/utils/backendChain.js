const ORDER = ['GEMINI', 'GROQ', 'NVIDIA', 'ONDEVICE', 'OLLAMA']

export const isNanoOnly = (backend) => backend === 'ONDEVICE'

export function buildBackendChain(preferred, availability = {}) {
  if (isNanoOnly(preferred)) return ['ONDEVICE']
  const candidates = ORDER.filter(b => b !== 'ONDEVICE' || availability.ONDEVICE === true)
  const viable = candidates.filter(b => availability[b] !== false)
  const base = viable.length > 0 ? viable : candidates
  if (preferred && base.includes(preferred)) {
    return [preferred, ...base.filter(b => b !== preferred)]
  }
  return base
}
