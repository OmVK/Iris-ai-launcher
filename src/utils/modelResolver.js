import { useAIStore } from '../stores/aiStore'
import { GEMINI_ALIASES, automaticModels, buildCatalog, cleanModelId, tryOrder } from './modelCatalog'
import { AIError, explainAIError, pickFailure, readAIError, tryModels } from './aiErrors'

const CATALOG_KEY = 'iris_models_v2'
const ASIDE_KEY = 'iris_models_aside'
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

const LIST_URLS = {
  GEMINI: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
  GROQ: 'https://api.groq.com/openai/v1/models',
  NVIDIA: 'https://integrate.api.nvidia.com/v1/models',
}
export const CHAT_URLS = {
  GROQ: 'https://api.groq.com/openai/v1/chat/completions',
  NVIDIA: 'https://integrate.api.nvidia.com/v1/chat/completions',
}

const readJson = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
}
const writeJson = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}

export const authHeaders = (provider, key) => (
  provider === 'GEMINI' ? { 'x-goog-api-key': key.trim() } : { Authorization: `Bearer ${key.trim()}` }
)

const getCatalog = (provider) => {
  const saved = readJson(CATALOG_KEY)[provider]
  return Array.isArray(saved?.ids) ? saved : { at: 0, ids: [], photo: [] }
}

export function getCachedModels(provider) {
  const { ids } = getCatalog(provider)
  return ids.length > 0 || provider !== 'GEMINI' ? ids : GEMINI_ALIASES
}

export const activeModel = (provider) => useAIStore.getState().models[provider] || ''

export const spareModels = (provider) => tryOrder({ provider, ids: getCachedModels(provider), aside: readJson(ASIDE_KEY) })

function restModels(provider, rests) {
  const now = Date.now()
  const aside = Object.fromEntries(Object.entries(readJson(ASIDE_KEY)).filter(([, until]) => until > now))
  for (const { model, time } of rests) aside[`${provider}:${model}`] = now + time
  writeJson(ASIDE_KEY, aside)
}

function applyBestModel(provider, ids) {
  const { models, pinnedModels, setModel } = useAIStore.getState()
  if (pinnedModels[provider] && ids.includes(models[provider])) return
  const [best] = tryOrder({ provider, ids, aside: readJson(ASIDE_KEY) })
  if (best && (best !== models[provider] || pinnedModels[provider])) setModel(provider, best)
}

async function fetchCatalog(provider, key) {
  const res = await fetch(LIST_URLS[provider], { headers: authHeaders(provider, key), signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw await readAIError(provider, res)
  const data = await res.json()
  return buildCatalog(provider, data?.models || data?.data)
}

const saveCatalog = (provider, catalog) => {
  if (catalog.ids.length > 0) writeJson(CATALOG_KEY, { ...readJson(CATALOG_KEY), [provider]: catalog })
}

const noteKey = (provider, key, error) => {
  const { setKeyProblem } = useAIStore.getState()
  if (!error) setKeyProblem(provider, '', key)
  else if (error.kind === 'key') setKeyProblem(provider, error.message, key)
}

export async function refreshModels(provider, key, { force = false } = {}) {
  const saved = getCatalog(provider)
  if (!key?.trim()) return getCachedModels(provider)
  if (!force && saved.ids.length > 0 && Date.now() - saved.at < DAY) return saved.ids
  try {
    const catalog = await fetchCatalog(provider, key)
    if (provider !== 'NVIDIA') noteKey(provider, key, null)
    if (catalog.ids.length > 0) {
      saveCatalog(provider, catalog)
      applyBestModel(provider, catalog.ids)
      return catalog.ids
    }
  } catch (e) {
    noteKey(provider, key, e)
  }
  return getCachedModels(provider)
}

export function chooseAutomaticModel(provider) {
  useAIStore.getState().setModel(provider, '')
  applyBestModel(provider, getCachedModels(provider))
}

export async function requestAI({ provider, key, send, photo = false }) {
  const attempt = async (force) => {
    const ids = await refreshModels(provider, key, { force })
    const aside = readJson(ASIDE_KEY)
    const photoIds = getCatalog(provider).photo || []
    const models = photo && provider !== 'GEMINI'
      ? tryOrder({ provider, ids: photoIds, current: localStorage.getItem(`iris_photo_model_${provider}`) || '', aside })
      : tryOrder({ provider, ids, current: activeModel(provider), aside })
    return tryModels({ provider, models, send, maxTries: photo ? 8 : 5 })
  }

  const listAge = Date.now() - getCatalog(provider).at
  let outcome = await attempt(false)
  if (!outcome.res && listAge > 10 * 60 * 1000 && outcome.failed.some((f) => f.error.kind === 'model')) {
    outcome = await attempt(true)
  }
  const { res, model, failed } = outcome

  const rests = failed
    .filter(({ error }) => error.kind === 'model' || (res && !photo && ['quota', 'other'].includes(error.kind)))
    .map((f) => ({ model: f.model, time: f.error.kind === 'model' ? 30 * DAY : f.error.kind === 'quota' ? HOUR : DAY }))
  if (rests.length > 0) restModels(provider, rests)

  if (!res) {
    if (failed.length === 0) await fetchCatalog(provider, key)
    const error = pickFailure(failed.map((f) => f.error))
      || new AIError(provider, 'model', explainAIError(provider, 404).message, 404)
    noteKey(provider, key, error)
    throw error
  }
  noteKey(provider, key, null)
  if (photo && provider !== 'GEMINI') localStorage.setItem(`iris_photo_model_${provider}`, model)
  else if (failed.some((f) => f.error.kind !== 'busy')) {
    const { pinnedModels, setModel } = useAIStore.getState()
    const gone = failed.some((f) => f.model === activeModel(provider) && f.error.kind === 'model')
    if (!pinnedModels[provider] || gone) setModel(provider, model)
  }
  return { res, model }
}

export async function checkKey(provider, key) {
  const known = provider === 'NVIDIA' && useAIStore.getState().keyProblems.NVIDIA
  if (known) throw new AIError(provider, 'key', known)
  try {
    const catalog = await fetchCatalog(provider, key)
    saveCatalog(provider, catalog)
    applyBestModel(provider, catalog.ids)
    if (provider !== 'NVIDIA') noteKey(provider, key, null)
  } catch (e) {
    noteKey(provider, key, e)
    throw e
  }
}

export async function verifyKey(provider, key) {
  const catalog = await fetchCatalog(provider, key)
  if (provider === 'NVIDIA') {
    const { res, failed } = await tryModels({
      provider,
      models: catalog.ids,
      send: (model) => fetch(CHAT_URLS.NVIDIA, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(provider, key) },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ model, messages: [{ role: 'user', content: 'Hi' }], max_tokens: 1 }),
      }),
    })
    const error = res ? null : pickFailure(failed.map((f) => f.error))
    if (error && error.kind !== 'quota') throw error
  }
  saveCatalog(provider, catalog)
  return automaticModels(provider, catalog.ids)
}

export const sanitizeGeminiModelId = (id) => cleanModelId(id) || GEMINI_ALIASES[0]

export function normalizeGeminiContents(contents) {
  if (!Array.isArray(contents)) return []
  const normalized = []
  for (const item of contents) {
    if (!item || !Array.isArray(item.parts) || item.parts.length === 0) continue
    const role = item.role === 'model' || item.role === 'assistant' ? 'model' : 'user'
    const validParts = item.parts.filter(p => p && (typeof p.text === 'string' ? p.text.length > 0 : Boolean(p.inlineData || p.inline_data)))
    if (validParts.length === 0) continue
    if (normalized.length === 0 && role === 'model') {
      continue
    }
    const prev = normalized[normalized.length - 1]
    if (prev && prev.role === role) {
      prev.parts = [...prev.parts, ...validParts]
    } else {
      normalized.push({ role, parts: [...validParts] })
    }
  }
  return normalized
}

export function extractGeminiPartsText(parts) {
  if (!Array.isArray(parts)) return ''
  let out = ''
  for (const p of parts) {
    if (p && !p.thought && typeof p.text === 'string') {
      out += p.text
    }
  }
  return out
}

export function buildGeminiPayload(modelId, contents, systemInstructionText) {
  const safeContents = normalizeGeminiContents(contents)
  const isGemma = (modelId || '').toLowerCase().includes('gemma')
  if (isGemma || !systemInstructionText) {
    if (systemInstructionText && safeContents.length > 0) {
      const cloned = safeContents.map((c, idx) => {
        if (idx === 0 && c.role === 'user' && Array.isArray(c.parts) && c.parts.length > 0) {
          const firstPart = c.parts[0]
          if (typeof firstPart.text === 'string') {
            return {
              ...c,
              parts: [
                { ...firstPart, text: `[System Instructions]:\n${systemInstructionText}\n\n[User Request]:\n${firstPart.text}` },
                ...c.parts.slice(1),
              ],
            }
          }
          return {
            ...c,
            parts: [{ text: `[System Instructions]:\n${systemInstructionText}` }, ...c.parts],
          }
        }
        return c
      })
      return { contents: cloned }
    }
    return { contents: safeContents }
  }
  return {
    contents: safeContents,
    systemInstruction: { parts: [{ text: systemInstructionText }] },
  }
}
