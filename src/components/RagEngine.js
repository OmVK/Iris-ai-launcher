const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'to', 'of', 'in', 'on', 'at',
  'by', 'for', 'with', 'about', 'against', 'between', 'into', 'through', 'during', 'before',
  'after', 'above', 'below', 'from', 'up', 'down', 'out', 'off', 'over', 'under', 'again',
  'further', 'then', 'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'any',
  'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only',
  'own', 'same', 'so', 'than', 'too', 'very', 's', 't', 'can', 'will', 'just', 'don', 'should', 'now',
])

const CACHE_TTL_MS = 8000
let _cachedIndex = null
let _cachedIndexAt = 0

function tokenize(text) {
  if (!text || typeof text !== 'string') return []
  return text
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?"'[\]]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 1 && !STOP_WORDS.has(word))
}

function safeJsonParse(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function collectUnifiedDocuments() {
  const docs = []

  const fs = safeJsonParse('iris_virtual_fs', {})
  if (fs && typeof fs === 'object') {
    for (const path of Object.keys(fs)) {
      const node = fs[path]
      if (node && node.type === 'file' && typeof node.content === 'string') {
        docs.push({
          path,
          name: path.split('/').pop() || path,
          source: 'FILE',
          content: `${path.split('/').pop() || ''} ${node.content}`,
          rawContent: node.content,
        })
      }
    }
  }

  const notes = safeJsonParse('iris_voice_notes', [])
  if (Array.isArray(notes)) {
    notes.forEach((n, idx) => {
      const text = typeof n === 'string' ? n : (n?.text || n?.content || '')
      if (text && text.trim()) {
        docs.push({
          path: `notes://note-${n?.id || idx}`,
          name: `Voice Note ${idx + 1}`,
          source: 'NOTE',
          content: text,
          rawContent: text,
        })
      }
    })
  }

  const tasks = safeJsonParse('iris_day_tasks', [])
  if (Array.isArray(tasks)) {
    tasks.forEach((t, idx) => {
      const text = typeof t === 'string' ? t : (t?.text || t?.title || '')
      if (text && text.trim()) {
        const meta = t?.time ? ` (${t.time})` : ''
        docs.push({
          path: `tasks://task-${t?.id || idx}`,
          name: `Task${meta}`,
          source: 'TASK',
          content: `${text}${meta}`,
          rawContent: `${text}${meta}`,
        })
      }
    })
  }

  const memories = safeJsonParse('iris_long_term_memory_v1', [])
  if (Array.isArray(memories)) {
    memories.forEach((m, idx) => {
      const text = typeof m === 'string' ? m : (m?.text || m?.fact || '')
      if (text && text.trim()) {
        docs.push({
          path: `memory://fact-${idx}`,
          name: 'Memory Vault',
          source: 'MEMORY',
          content: text,
          rawContent: text,
        })
      }
    })
  }

  const notifs = safeJsonParse('iris_notif_archive_v1', [])
  if (Array.isArray(notifs)) {
    notifs.slice(0, 60).forEach((n, idx) => {
      const title = n?.title || n?.appName || ''
      const body = n?.text || ''
      if (title || body) {
        docs.push({
          path: `notif://${n?.id || idx}`,
          name: title || 'Notification',
          source: 'NOTIFICATION',
          content: `${title} ${body}`,
          rawContent: `${title}: ${body}`.trim(),
        })
      }
    })
  }

  return docs
}

function getOrBuildIndex() {
  const now = Date.now()
  if (_cachedIndex && (now - _cachedIndexAt) < CACHE_TTL_MS) {
    return _cachedIndex
  }

  const rawDocs = collectUnifiedDocuments()
  const df = new Map()
  let totalLen = 0

  const indexedDocs = rawDocs.map(doc => {
    const tokens = tokenize(doc.content)
    const tf = new Map()
    for (const tok of tokens) {
      tf.set(tok, (tf.get(tok) || 0) + 1)
    }
    for (const uniqueTok of tf.keys()) {
      df.set(uniqueTok, (df.get(uniqueTok) || 0) + 1)
    }
    totalLen += tokens.length
    return { ...doc, length: tokens.length, tf }
  })

  const avgdl = indexedDocs.length > 0 ? totalLen / indexedDocs.length : 1
  _cachedIndex = { docs: indexedDocs, df, avgdl, totalDocs: indexedDocs.length }
  _cachedIndexAt = now
  return _cachedIndex
}

export function invalidateRagIndex() {
  _cachedIndex = null
  _cachedIndexAt = 0
}

export function searchRAG(queryText, limit = 8) {
  if (!queryText || typeof queryText !== 'string' || !queryText.trim()) {
    return []
  }

  const queryTokens = tokenize(queryText)
  if (queryTokens.length === 0) return []

  const { docs, df, avgdl, totalDocs } = getOrBuildIndex()
  if (totalDocs === 0) return []

  const k1 = 1.5
  const b = 0.75
  const uniqueQuery = Array.from(new Set(queryTokens))
  const results = []

  for (const doc of docs) {
    if (doc.length === 0) continue
    let score = 0

    for (const term of uniqueQuery) {
      let freq = doc.tf.get(term) || 0
      if (freq === 0 && term.length >= 3) {
        for (const [docTerm, count] of doc.tf.entries()) {
          if (docTerm.startsWith(term)) {
            freq += count * 0.65
            break
          }
        }
      }
      if (freq <= 0) continue

      const docFreq = df.get(term) || 1
      const idf = Math.log(1 + (totalDocs - docFreq + 0.5) / (docFreq + 0.5))
      const denom = freq + k1 * (1 - b + b * (doc.length / avgdl))
      score += idf * ((freq * (k1 + 1)) / denom)
    }

    if (score <= 0) continue

    const lines = (doc.rawContent || '').split('\n')
    let bestLine = lines[0] || ''
    let maxMatches = -1
    for (const line of lines) {
      const lowerLine = line.toLowerCase()
      let matches = 0
      for (const t of uniqueQuery) {
        if (lowerLine.includes(t)) matches++
      }
      if (matches > maxMatches) {
        maxMatches = matches
        bestLine = line
      }
    }

    const trimmed = bestLine.trim()
    const snippet = trimmed.length > 120 ? `${trimmed.substring(0, 120)}...` : (trimmed || (doc.rawContent || '').substring(0, 80))

    results.push({
      path: doc.path,
      name: doc.name,
      source: doc.source,
      score,
      snippet,
    })
  }

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}
