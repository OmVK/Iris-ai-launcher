import { registerPlugin } from '@capacitor/core'
import { useAssistantStore } from '../stores/assistantStore'

const LauncherPlugin = registerPlugin('LauncherPlugin')

const MEMORY_FACTS_KEY = 'iris_long_term_memory_v1'
const ROLLING_HISTORY_KEY = 'iris_rolling_conversation_v1'
const MAX_FACTS = 40
const MAX_ROLLING_TURNS = 20

export function getLongTermMemories() {
  try {
    const raw = localStorage.getItem(MEMORY_FACTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(f => typeof f === 'string' && f.trim()) : []
  } catch {
    return []
  }
}

export function saveLongTermMemoryFacts(facts = [], skipNativeSync = false) {
  if (!Array.isArray(facts) || facts.length === 0) return getLongTermMemories()
  try {
    let updated = getLongTermMemories()
    let changed = false
    for (const fact of facts) {
      if (!fact || typeof fact !== 'string') continue
      const cleaned = fact.replace(/\s+/g, ' ').trim()
      if (cleaned.length < 4 || cleaned.length > 260) continue
      const lowerCleaned = cleaned.toLowerCase()
      updated = updated.filter(f => f.toLowerCase() !== lowerCleaned)
      updated.push(cleaned)
      changed = true
    }
    if (!changed) return updated
    const trimmed = updated.slice(-MAX_FACTS)
    localStorage.setItem(MEMORY_FACTS_KEY, JSON.stringify(trimmed))
    if (!skipNativeSync) syncMemoryToNative(trimmed, null)
    return trimmed
  } catch {
    return getLongTermMemories()
  }
}

export function saveLongTermMemoryFact(fact) {
  return saveLongTermMemoryFacts([fact], false)
}

export function deleteLongTermMemoryFact(index) {
  try {
    const current = getLongTermMemories()
    if (index < 0 || index >= current.length) return current
    const next = current.filter((_, i) => i !== index)
    localStorage.setItem(MEMORY_FACTS_KEY, JSON.stringify(next))
    syncMemoryToNative(next, null)
    return next
  } catch {
    return getLongTermMemories()
  }
}

export function clearLongTermMemories() {
  try {
    localStorage.setItem(MEMORY_FACTS_KEY, JSON.stringify([]))
    syncMemoryToNative([], null)
  } catch {}
  return []
}

export function extractAndStoreMemoriesFromTurn(userText, aiResponse = '', skipNativeSync = false) {
  if (!userText || typeof userText !== 'string') return []
  const extracted = []
  const cleanUser = userText.trim()

  const explicitMatch = cleanUser.match(/(?:remember\s+(?:that\s+)?|don'?t\s+forget\s+(?:that\s+)?|keep\s+in\s+mind\s+(?:that\s+)?|note\s+that\s+)([^.!?\n]{5,180})/i)
  if (explicitMatch?.[1]) {
    extracted.push(`User asked to remember: ${explicitMatch[1].trim()}`)
  }

  const identityPatterns = [
    /\bmy\s+name\s+is\s+([A-Za-z][A-Za-z'-]{1,24}(?:\s+[A-Za-z][A-Za-z'-]{1,24})?)(?=\s+(?:and|but|so|because|who|that)\b|[,.!?]|$)/i,
    /\bcall\s+me\s+([A-Za-z][A-Za-z'-]{1,24})(?=\s+(?:and|but|so|because|when|please)\b|[,.!?]|$)/i,
    /\bi\s+(?:am\s+a|work\s+as\s+(?:a|an)?|study)\s+([A-Za-z0-9\s,&-]{3,45}?)(?=\s+(?:and|but|so|because|in|at)\b|[,.!?]|$)/i,
    /\bi\s+live\s+in\s+([A-Za-z\s]{2,35}?)(?=\s+(?:and|but|so|because|near|with)\b|[,.!?]|$)/i,
    /\bmy\s+(girlfriend|boyfriend|wife|husband|partner|best\s+friend|brother|sister|mom|mother|dad|father|boss|manager|dog|cat)(?:'s\s+name)?\s+is\s+([A-Za-z][A-Za-z'-]{1,24}(?:\s+[A-Za-z][A-Za-z'-]{1,20})?)(?=\s+(?:and|but|so|because|who)\b|[,.!?]|$)/i,
    /\bmy\s+(?:favorite|preferred)\s+([a-z\s]{2,22})\s+is\s+([^.!?,]{2,40})/i,
    /\bi\s+(?:always\s+)?prefer\s+([^.!?,]{4,65})/i,
  ]

  for (const regex of identityPatterns) {
    const m = cleanUser.match(regex)
    if (m) {
      extracted.push(`User fact: "${m[0].trim()}"`)
    }
  }

  if (aiResponse && typeof aiResponse === 'string') {
    const tagRegex = /\[\[MEMORY:\s*([^\]]+)\]\]/gi
    let match
    while ((match = tagRegex.exec(aiResponse)) !== null) {
      if (match[1]?.trim()) {
        extracted.push(match[1].trim())
      }
    }
  }

  if (extracted.length > 0) {
    saveLongTermMemoryFacts(extracted, skipNativeSync)
  }
  return extracted
}

export function stripMemoryTags(text) {
  if (!text || typeof text !== 'string') return text
  return text.replace(/\[\[MEMORY:\s*[^\]]+\]\]/gi, '').trim()
}

export function getRollingConversationHistory() {
  const turns = []
  try {
    const raw = localStorage.getItem(ROLLING_HISTORY_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        for (const t of parsed) {
          if (t && (t.role === 'user' || t.role === 'assistant') && t.text) {
            turns.push({ role: t.role, text: t.text })
          }
        }
      }
    }
  } catch {}

  if (turns.length === 0) {
    try {
      const { isPrivateSession, _savedChatLog, chatLog: openLog } = useAssistantStore.getState()
      const chatLog = (isPrivateSession ? _savedChatLog : openLog) || []
      for (const msg of chatLog.slice(-14)) {
        if (msg?.text && !msg.loading && (msg.type === 'user' || msg.type === 'assistant')) {
          turns.push({
            role: msg.type === 'user' || msg.sender === 'USER' ? 'user' : 'assistant',
            text: msg.text
          })
        }
      }
    } catch {}
  }

  return turns.slice(-MAX_ROLLING_TURNS)
}

export function appendConversationTurn(userText, assistantText) {
  if (!userText && !assistantText) return
  try {
    const current = getRollingConversationHistory()
    if (userText) {
      const last = current[current.length - 1]
      if (!last || last.role !== 'user' || last.text !== userText) {
        current.push({ role: 'user', text: userText })
      }
    }
    if (assistantText) {
      const cleanReply = stripMemoryTags(assistantText)
      const last = current[current.length - 1]
      if (!last || last.role !== 'assistant' || last.text !== cleanReply) {
        current.push({ role: 'assistant', text: cleanReply })
      }
    }
    const trimmed = current.slice(-MAX_ROLLING_TURNS)
    localStorage.setItem(ROLLING_HISTORY_KEY, JSON.stringify(trimmed))
    extractAndStoreMemoriesFromTurn(userText, assistantText, true)
    syncMemoryToNative(null, trimmed)
  } catch {}
}

export function buildMemoryPromptBlock() {
  const facts = getLongTermMemories()
  if (!facts.length) return ''
  return `\n[PERSISTENT LONG-TERM USER MEMORY VAULT — FACTS YOU REMEMBER ABOUT THE USER]:\n${facts.map((f, i) => `${i + 1}. ${f}`).join('\n')}\nUse these remembered facts naturally for continuity without repeating them unless relevant.`
}

export function syncMemoryToNative(factsList = null, historyList = null) {
  try {
    const facts = factsList || getLongTermMemories()
    const history = historyList || getRollingConversationHistory()
    if (typeof LauncherPlugin?.syncMemoryVault === 'function') {
      LauncherPlugin.syncMemoryVault({
        memoriesJson: JSON.stringify(facts),
        historyJson: JSON.stringify(history.slice(-16))
      }).catch(() => {})
    }
  } catch {}
}
