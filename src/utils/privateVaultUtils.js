export const VAULT_FOLDERS = ['private_vault', 'silent_captures']

const MEDIA_EXT_RE = /\.(jpg|jpeg|png|webp|heic|mp4|webm|mov|m4a|aac|mp3|wav)$/i
const VIDEO_EXT_RE = /\.(mp4|webm|mov)$/i
const AUDIO_EXT_RE = /\.(m4a|aac|mp3|wav)$/i

export function isEncryptedVaultFile(name) {
  return typeof name === 'string' && name.endsWith('.enc')
}

export function originalVaultName(name) {
  return String(name || '').trim().replace(/\.enc$/, '')
}

export function isVaultMediaFile(name) {
  return typeof name === 'string' && MEDIA_EXT_RE.test(originalVaultName(name))
}

export function classifyVaultMediaType(name) {
  const s = originalVaultName(name)
  if (VIDEO_EXT_RE.test(s)) return 'video'
  if (AUDIO_EXT_RE.test(s)) return 'audio'
  return 'photo'
}

export function buildVaultFileName(originalName, nowMs = Date.now(), index = 0) {
  const raw = String(originalName || '').trim()
  if (!raw) {
    return `vault_${nowMs}_${index}_media.jpg`
  }
  const lastDot = raw.lastIndexOf('.')
  const hasExt = lastDot > 0 && lastDot < raw.length - 1
  const base = (hasExt ? raw.slice(0, lastDot) : raw)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'media'
  const ext = hasExt ? raw.slice(lastDot).toLowerCase().replace(/[^.a-z0-9]/g, '') : '.jpg'
  return `vault_${nowMs}_${index}_${base}${ext || '.jpg'}`
}

export function getVaultMimeType(name) {
  const lower = originalVaultName(name).toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.heic')) return 'image/heic'
  if (lower.endsWith('.mp4')) return 'video/mp4'
  if (lower.endsWith('.webm')) return 'video/webm'
  if (lower.endsWith('.mov')) return 'video/quicktime'
  if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'audio/mp4'
  if (lower.endsWith('.mp3')) return 'audio/mpeg'
  if (lower.endsWith('.wav')) return 'audio/wav'
  return 'image/jpeg'
}
