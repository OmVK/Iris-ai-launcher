const SAFE_RESTORABLE_PAGES = new Set([
  'home',
  'drawer',
  'widgets',
  'assistant',
  'settings',
  'iris_tools',
  'zero_screen'
])

export function sanitizeRestoredPage(page) {
  if (typeof page === 'string' && SAFE_RESTORABLE_PAGES.has(page)) {
    return page
  }
  return 'home'
}

export function dataUriToBlob(raw) {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('blob:')) {
    return null
  }
  try {
    let mime = 'image/jpeg'
    let b64 = trimmed
    if (trimmed.startsWith('data:')) {
      const commaIdx = trimmed.indexOf(',')
      if (commaIdx <= 5) return null
      const header = trimmed.slice(5, commaIdx)
      const semiIdx = header.indexOf(';')
      if (semiIdx > 0) {
        mime = header.slice(0, semiIdx) || 'image/jpeg'
      } else if (header) {
        mime = header
      }
      b64 = trimmed.slice(commaIdx + 1)
    }
    const binary = atob(b64)
    const len = binary.length
    if (len === 0) return null
    const bytes = new Uint8Array(len)
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new Blob([bytes], { type: mime })
  } catch {
    return null
  }
}
