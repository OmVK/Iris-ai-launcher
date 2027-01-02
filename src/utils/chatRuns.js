export const MAX_CHATS = 10
export const MAX_MESSAGES = 50
export const THINKING = 'Thinking...'
export const NEW_CHAT = 'New Chat'

const PRIVATE_PREFIX = 'private_'
const HEAVY_IMAGE = 90000
let lastRun = 0

export const chatKeyOf = (state) => state.isPrivateSession ? `${PRIVATE_PREFIX}${state.privateRun}` : state.activeSessionId

export const leftPrivateChat = (key, state) => String(key).startsWith(PRIVATE_PREFIX) && key !== chatKeyOf(state)

export function createRun(state, cancel) {
  lastRun += 1
  return {
    id: `run_${Date.now()}_${lastRun}`,
    key: chatKeyOf(state),
    sessionId: state.isPrivateSession ? null : state.activeSessionId,
    isPrivate: Boolean(state.isPrivateSession),
    cancel,
  }
}

export function chatPlace(run, state) {
  if (!state.chatRuns.some(r => r.id === run.id)) return 'gone'
  if (run.key === chatKeyOf(state)) return 'open'
  if (run.isPrivate || !state.sessions.some(s => s.id === run.sessionId)) return 'gone'
  return state.activeSessionId === run.sessionId ? 'behind' : 'saved'
}

export const isGeneratingIn = (state) => state.chatRuns.some(r => r.key === chatKeyOf(state))

export const settleMessages = (log) => log.map(m => m.loading
  ? { ...m, text: m.text === THINKING ? 'Generation stopped.' : m.text, loading: false }
  : m)

export function placeAnswer(log, loadingId, answer) {
  return log.some(m => m.id === loadingId)
    ? log.map(m => m.id === loadingId ? answer : m)
    : [...log, answer]
}

export function lightLog(log) {
  if (!Array.isArray(log)) return []
  return log.slice(-MAX_MESSAGES).map(m => m?.imagePreview?.length > HEAVY_IMAGE
    ? { ...m, imagePreview: null, hadImageAttachment: true }
    : m)
}

export const logForStorage = (log) => lightLog(log)
  .filter(m => m && !(m.loading && m.text === THINKING))
  .map(m => m.loading ? { ...m, loading: false } : m)

export function trimSessions(sessions, keepId) {
  if (sessions.length <= MAX_CHATS) return sessions
  const recent = sessions.slice(-MAX_CHATS)
  const kept = sessions.find(s => s.id === keepId)
  return !kept || recent.includes(kept) ? recent : [kept, ...recent.slice(1)]
}

export const hasMessages = (log) => Array.isArray(log) && log.some(m => m && (m.loading || m.type !== 'system'))

const messageKey = (m) => m?.id ? String(m.id) : `${m?.sender}|${m?.time}|${m?.text}`

export function mergeLogs(saved, open) {
  if (!hasMessages(open)) return Array.isArray(saved) && saved.length > 0 ? saved : open
  if (!hasMessages(saved)) return open
  const openByKey = new Map(open.map(m => [messageKey(m), m]))
  const savedKeys = new Set(saved.map(messageKey))
  const isGreeting = (m) => m.type === 'system' && !m.loading && !m.id
  if (saved.every(m => openByKey.has(messageKey(m)) || isGreeting(m))) return open
  return [
    ...saved.map(m => openByKey.get(messageKey(m)) || m),
    ...open.filter(m => !savedKeys.has(messageKey(m)) && !isGreeting(m)),
  ]
}

export function mergeSessions(saved, current) {
  const currentById = new Map(current.map(s => [s.id, s]))
  const savedIds = new Set(saved.map(s => s.id))
  return [
    ...saved.map(s => {
      const mine = currentById.get(s.id)
      if (!mine) return s
      return { ...s, name: s.name === NEW_CHAT ? mine.name : s.name, log: mergeLogs(s.log, mine.log) }
    }),
    ...current.filter(s => !savedIds.has(s.id) && hasMessages(s.log)),
  ]
}
