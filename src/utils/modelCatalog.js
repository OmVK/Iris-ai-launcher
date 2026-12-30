export const GEMINI_ALIASES = ['gemini-flash-latest', 'gemini-flash-lite-latest']

const NOT_CHAT = /embed|image|veo|lyria|tts|audio|speech|voice|whisper|transcri|translat|(^|[-/])live(-|$)|aqa|guard|safety|moderat|rerank|retriev|reward|detector|clip|robotics|computer-use|research|customtools|orpheus|playai|pii|parse|ocr|calibration|deci(sion|der)|starcoder|cosmos|riva|learnlm/i
const UNSTABLE = /preview|exp(erimental)?(-|$)/i
const PHOTO_HINT = /(^|[-/.])(vl|vision|omni|multimodal|scout|maverick)([-/.]|$)/i

export const cleanModelId = (id) => String(id || '').trim().replace(/^models\//, '').replace(/\s+/g, '-')

export function modelSize(id) {
  const match = cleanModelId(id).toLowerCase().match(/(?:^|[-_/])(\d+(?:\.\d+)?)b(?![a-z0-9])/)
  return match ? parseFloat(match[1]) : 0
}

function scoreGemini({ id }) {
  const name = id.toLowerCase()
  if (name === GEMINI_ALIASES[0]) return 900
  if (name === GEMINI_ALIASES[1]) return 890
  const version = parseFloat(name.match(/^gemini-(\d+(?:\.\d+)?)/)?.[1]) || 0
  const penalty = (UNSTABLE.test(name) ? 40 : 0) + (/-\d{3}$/.test(name) ? 1 : 0)
  if (/^gemini-[\d.]+-flash-lite/.test(name)) return 995 + version * 10 - penalty
  if (/^gemini-[\d.]+-flash/.test(name)) return 1000 + version * 10 - penalty
  if (/^gemini-[\d.]+-pro/.test(name)) return 480 + version * 10 - penalty
  if (name.startsWith('gemini-')) return 500 + version * 10 - penalty
  return 100 + Math.min(modelSize(name), 50)
}

function scoreGroq({ id, created = 0, context_window: context = 0 }) {
  const years = Number(created) / 31557600
  const size = Math.log2(modelSize(id) || 20) / 2
  return years + size - (/compound/i.test(id) ? 5 : 0) - (context && context < 16000 ? 5 : 0)
}

function scoreNvidia({ id }) {
  const size = modelSize(id)
  const quick = /flash|lightning|instruct|chat|small|mini/i.test(id) ? 3 : 0
  const slow = (size > 150 ? 6 : 0) + (UNSTABLE.test(id) ? 3 : 0) + (/reasoning|code/i.test(id) ? 3 : 0)
  return (size >= 20 && size <= 150 ? 6 : 2) + quick - slow
}

const SCORES = { GEMINI: scoreGemini, GROQ: scoreGroq, NVIDIA: scoreNvidia }

export function rankModels(provider, entries) {
  const seen = new Set()
  return (entries || [])
    .map((entry) => ({ ...entry, id: cleanModelId(entry?.id || entry?.name) }))
    .filter((entry) => {
      if (!entry.id || seen.has(entry.id) || NOT_CHAT.test(entry.id) || entry.active === false) return false
      if (provider === 'GEMINI') {
        const methods = entry.supportedGenerationMethods
        if (Array.isArray(methods) && !methods.includes('generateContent')) return false
        if (!/^gem(ini|ma)-/i.test(entry.id)) return false
      }
      seen.add(entry.id)
      return true
    })
    .map((entry) => ({ entry, score: SCORES[provider](entry) }))
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => entry)
}

const readsPhotos = (entry) => {
  const inputs = entry.input_modalities || entry.architecture?.input_modalities
  return Array.isArray(inputs) ? inputs.includes('image') : PHOTO_HINT.test(entry.id)
}

export function buildCatalog(provider, entries, now = Date.now()) {
  const ranked = rankModels(provider, entries)
  return {
    at: now,
    ids: ranked.map((e) => e.id),
    photo: [...ranked.filter(readsPhotos), ...ranked.filter((e) => !readsPhotos(e))].map((e) => e.id),
  }
}

export function automaticModels(provider, ids) {
  if (provider !== 'GEMINI') return ids
  const everyday = [...new Set([...ids.filter((id) => scoreGemini({ id }) >= 890), ...GEMINI_ALIASES])]
  return ids.some((id) => scoreGemini({ id }) >= 890) || ids.length === 0 ? everyday : ids
}

export function tryOrder({ provider, ids, current = '', aside = {}, now = Date.now() }) {
  const resting = (id) => (aside[`${provider}:${id}`] || 0) > now
  const pool = automaticModels(provider, ids)
  const usable = [...new Set([current, ...pool].filter(Boolean))]
  return [...usable.filter((id) => !resting(id)), ...usable.filter(resting)]
}

export function stripThinking(text) {
  return String(text || '')
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>\s*/gi, '')
    .replace(/<think(?:ing)?>[\s\S]*$/i, '')
}
