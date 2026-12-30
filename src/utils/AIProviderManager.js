import { SecureStorage } from './secureStorage'
import { GenAI } from '../components/GenAIPlugin'
import { useAIStore } from '../stores/aiStore'
import { checkKey } from './modelResolver'
import { buildBackendChain } from './backendChain'
import { NANO_STATUS_TEXT } from './nanoClient'

const CACHE_TTL = 5 * 60 * 1000

const BACKENDS = ['ONDEVICE', 'GEMINI', 'GROQ', 'NVIDIA']

const statusCache = {
  ONDEVICE: { available: null, lastCheck: 0, error: null },
  GEMINI: { available: null, lastCheck: 0, error: null },
  GROQ: { available: null, lastCheck: 0, error: null },
  NVIDIA: { available: null, lastCheck: 0, error: null },
}

const checkOnDevice = async () => {
  const { status, error } = await GenAI.getStatus()
  if (status === 'available') return { available: true, error: null }
  return { available: false, error: error || NANO_STATUS_TEXT[status] || NANO_STATUS_TEXT.unavailable }
}

const checkCloud = async (backend) => {
  let key = null
  try {
    if (backend === 'GEMINI') {
      const { geminiKey } = useAIStore.getState()
      key = geminiKey || await SecureStorage.getItem('gemini_api_key') || localStorage.getItem('gemini_api_key')
    } else if (backend === 'GROQ') {
      const { groqKey } = useAIStore.getState()
      key = groqKey || await SecureStorage.getItem('groq_api_key') || localStorage.getItem('groq_api_key')
    } else if (backend === 'NVIDIA') {
      key = await SecureStorage.getItem('nvidia_api_key') || localStorage.getItem('nvidia_api_key')
    }
  } catch {}
  if (!key) return { available: false, error: 'No API key configured' }

  try {
    await checkKey(backend, key)
    return { available: true, error: null }
  } catch (e) {
    return { available: false, error: e.name === 'AbortError' || e.name === 'TimeoutError' ? 'Connection timeout' : e.message }
  }
}

export const checkBackend = async (backend, force = false) => {
  const cached = statusCache[backend]
  const now = Date.now()
  if (!force && cached.available !== null && (now - cached.lastCheck) < CACHE_TTL) {
    return { available: cached.available, error: cached.error }
  }

  let result
  if (backend === 'ONDEVICE') result = await checkOnDevice()
  else result = await checkCloud(backend)

  statusCache[backend] = { available: result.available, lastCheck: now, error: result.error }
  return result
}

export const checkAllBackends = async (force = false) => {
  const results = {}
  await Promise.all(BACKENDS.map(async (b) => {
    results[b] = await checkBackend(b, force)
  }))
  return results
}

export const getBackendPriorityChain = (preferred) => buildBackendChain(
  preferred,
  Object.fromEntries(BACKENDS.map(b => [b, statusCache[b].available]))
)

export const getBackendStatus = (backend) => {
  const cached = statusCache[backend]
  if (!cached || cached.available === null) return 'unknown'
  return cached.available ? 'online' : 'offline'
}

export const getBackendError = (backend) => statusCache[backend]?.error || null

