import { currentBackend } from '../utils/backendChain'
import { create } from 'zustand'
import { formatClock } from '../utils/clockFormat.js'
import {
  NEW_CHAT, THINKING, chatKeyOf, chatPlace, createRun, hasMessages, isGeneratingIn, lightLog, logForStorage,
  mergeLogs, mergeSessions, placeAnswer, settleMessages, trimSessions,
} from '../utils/chatRuns.js'

const DEFAULT_LOG = [
  { time: "READY", sender: "IRIS", text: "Hi! How can I help you today?", type: "system" }
]

const normalizePersona = (raw) => {
  return raw || 'CHAT'
}

const SESSIONS_KEY = 'iris_assistant_sessions'

const readSessions = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSIONS_KEY) || 'null')
    if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(s => ({ ...s, log: logForStorage(s.log) }))
  } catch {}
  return null
}

const readActiveId = () => {
  try { return localStorage.getItem('iris_assistant_active_session') || 'default' } catch { return 'default' }
}

const saveActiveId = (id) => {
  try { localStorage.setItem('iris_assistant_active_session', id) } catch {}
}

const loadChatLog = (sessions) => {
  try {
    const activeId = readActiveId()
    const found = sessions.find(s => s.id === activeId)
    if (found && Array.isArray(found.log) && found.log.length > 0) {
      // Upgrade old military default greeting if it was untouched
      if (found.log.length === 1 && found.log[0]?.text?.includes('Secure neuro-link established')) {
        return DEFAULT_LOG
      }
      return found.log
    }
  } catch {}
  return DEFAULT_LOG
}

const initSessions = trimSessions(readSessions() || [{ id: 'default', name: NEW_CHAT, log: DEFAULT_LOG }], readActiveId())

let sessionsLoaded = false
let saveHeldBack = false

const savedChatsStillLocked = () => !sessionsLoaded
  && localStorage.getItem(SESSIONS_KEY) === null
  && localStorage.getItem(`ks_${SESSIONS_KEY}`) !== null

const saveSessions = (sessions) => {
  try {
    if (savedChatsStillLocked()) {
      saveHeldBack = true
      return
    }
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.map(s => ({ ...s, log: logForStorage(s.log) }))))
    saveHeldBack = false
  } catch {}
}

const normalLogOf = (s) => s.isPrivateSession ? s._savedChatLog : s.chatLog

const withOpenLog = (s, keepEmpty = false) => {
  const log = normalLogOf(s)
  if (!log) return s.sessions
  if (s.sessions.some(x => x.id === s.activeSessionId)) {
    return s.sessions.map(x => x.id === s.activeSessionId ? { ...x, log: lightLog(log) } : x)
  }
  return keepEmpty || hasMessages(log)
    ? trimSessions([...s.sessions, { id: s.activeSessionId, name: NEW_CHAT, log: lightLog(log) }], s.activeSessionId)
    : s.sessions
}

const incognitoLog = (text) => [{ time: "INCOGNITO", sender: "IRIS", text, type: "system" }]

const EMPTY_INPUT = { textPrompt: '', attachedImage: null, attachedFile: null, attachedContexts: [] }
const NO_TRANSCRIPT = { activeUserTranscript: '', activeAiResponse: '' }

const cancelRuns = (runs) => runs.forEach(r => { try { r.cancel?.() } catch {} })

const withGenerating = (s, patch) => ({ ...patch, isGenerating: isGeneratingIn({ ...s, ...patch }) })

export const useAssistantStore = create((set, get) => ({
  chatLog: loadChatLog(initSessions),
  textPrompt: '',
  isListening: false,
  isSpeaking: false,
  isGenerating: false,
  isLiveVoice: false,
  isPrivateSession: false,
  webSearchEnabled: (() => { try { return localStorage.getItem('iris_web_search_enabled') === 'true' } catch { return false } })(),
  isLiveScreenOpen: false,
  showVoiceOverlay: false,
  activeUserTranscript: '',
  activeAiResponse: '',
  showLiveConfigModal: false,
  liveSetupEngine: (() => { try { return currentBackend(localStorage.getItem('system_llm_backend')) || 'GEMINI' } catch { return 'GEMINI' } })(),
  liveSetupKey: '',
  assistantPersona: (() => { try { return normalizePersona(localStorage.getItem('iris_assistant_persona')) } catch { return 'CHAT' } })(),
  attachedImage: null,
  attachedFile: null,
  attachedContexts: [],
  sessions: initSessions,
  activeSessionId: readActiveId(),
  privateRun: 0,
  chatRuns: [],
  _savedChatLog: null,
  _savedInput: null,

  setChatLog: (updater) => set((s) => ({
    chatLog: typeof updater === 'function' ? updater(s.chatLog) : updater
  })),
  setTextPrompt: (v) => set({ textPrompt: v }),
  setIsListening: (v) => set({ isListening: v }),
  setIsSpeaking: (v) => set({ isSpeaking: v }),
  setIsGenerating: (v) => set({ isGenerating: v }),
  setIsLiveVoice: (v) => set({ isLiveVoice: v }),
  setIsPrivateSession: (v) => { if (Boolean(v) !== get().isPrivateSession) get().togglePrivate() },
  setWebSearchEnabled: (v) => {
    if (!get().isPrivateSession) try { localStorage.setItem('iris_web_search_enabled', String(v)) } catch {}
    set({ webSearchEnabled: v })
  },
  setIsLiveScreenOpen: (v) => set({ isLiveScreenOpen: v }),
  setShowVoiceOverlay: (v) => set({ showVoiceOverlay: v }),
  setActiveUserTranscript: (v) => set({ activeUserTranscript: v }),
  setActiveAiResponse: (v) => set({ activeAiResponse: v }),
  setShowLiveConfigModal: (v) => set({ showLiveConfigModal: v }),
  setLiveSetupEngine: (v) => { set({ liveSetupEngine: v }) },
  setLiveSetupKey: (v) => set({ liveSetupKey: v }),
  setAssistantPersona: (v) => {
    try { localStorage.setItem('iris_assistant_persona', v) } catch {}
    set({ assistantPersona: v })
  },
  setAttachedImage: (v) => set({ attachedImage: v }),
  setAttachedFile: (v) => set({ attachedFile: v }),
  setAttachedContexts: (v) => set({ attachedContexts: v }),

  setSessions: (updater) => set((s) => ({
    sessions: typeof updater === 'function' ? updater(s.sessions) : updater
  })),
  setActiveSessionId: (v) => {
    saveActiveId(v)
    set({ activeSessionId: v })
  },

  hydrateEncryptedSessions: () => {
    sessionsLoaded = true
    const s = get()
    const saved = readSessions()
    if (saved) {
      const sessions = trimSessions(mergeSessions(saved, withOpenLog(s)), s.activeSessionId)
      const savedLog = saved.find(x => x.id === s.activeSessionId)?.log
      const log = mergeLogs(savedLog, normalLogOf(s) || DEFAULT_LOG)
      set({ sessions, ...(s.isPrivateSession ? { _savedChatLog: log } : { chatLog: log }) })
    }
    if (saveHeldBack) get().persistSessions()
  },

  autoTitleSession: (firstPromptText) => {
    const { sessions, activeSessionId, isPrivateSession } = get()
    if (isPrivateSession || !firstPromptText) return
    const cleaned = firstPromptText.replace(/\s+/g, ' ').trim()
    if (!cleaned) return
    const title = cleaned.length > 28 ? cleaned.slice(0, 28) + '…' : cleaned
    const updated = sessions.map(s => {
      if (s.id === activeSessionId && (s.name === 'Default Session Node' || s.name.startsWith('Session Node #') || s.name === NEW_CHAT)) {
        return { ...s, name: title }
      }
      return s
    })
    saveSessions(updated)
    set({ sessions: updated })
  },

  persistSessions: () => {
    const sessions = withOpenLog(get())
    saveSessions(sessions)
    set({ sessions })
  },

  startRun: (cancel) => {
    const s = get()
    if (isGeneratingIn(s)) return null
    const run = createRun(s, cancel)
    set({
      chatRuns: [...s.chatRuns, run],
      isGenerating: true,
      ...(run.isPrivate ? {} : { sessions: withOpenLog(s, true) })
    })
    return run
  },

  isRunLive: (run) => chatPlace(run, get()) !== 'gone',

  updateRunChat: (run, updater) => {
    const s = get()
    const place = chatPlace(run, s)
    if (place === 'open') set({ chatLog: updater(s.chatLog) })
    else if (place === 'behind') set({ _savedChatLog: updater(s._savedChatLog || []) })
    else if (place === 'saved') {
      set({ sessions: s.sessions.map(x => x.id === run.sessionId ? { ...x, log: updater(x.log || []) } : x) })
    }
    return place
  },

  finishRun: (run, answer) => {
    const place = get().updateRunChat(run, log => placeAnswer(log, run.id, answer))
    get().endRun(run)
    if (place !== 'gone' && !run.isPrivate) get().persistSessions()
    return place
  },

  endRun: (run) => {
    const place = get().updateRunChat(run, log => log.some(m => m.id === run.id && m.loading) ? settleMessages(log) : log)
    const s = get()
    const patch = { chatRuns: s.chatRuns.filter(r => r.id !== run.id) }
    set(place === 'open' ? withGenerating(s, patch) : patch)
  },

  stopOpenRun: () => {
    const s = get()
    const key = chatKeyOf(s)
    const stopped = s.chatRuns.filter(r => r.key === key)
    const pending = s.chatLog.some(m => m.loading)
    set({
      chatRuns: s.chatRuns.filter(r => r.key !== key),
      isGenerating: false,
      ...(pending ? { chatLog: settleMessages(s.chatLog) } : {}),
      ...(s.activeAiResponse === THINKING ? { activeAiResponse: '' } : {})
    })
    cancelRuns(stopped)
    if (stopped.length > 0 || pending) get().persistSessions()
  },

  cancelAllRuns: () => {
    const { chatRuns } = get()
    set({ chatRuns: [], isGenerating: false })
    cancelRuns(chatRuns)
  },

  clearPrivateChat: (text, input = {}) => {
    const s = get()
    set(withGenerating(s, {
      privateRun: s.privateRun + 1,
      chatRuns: s.chatRuns.filter(r => !r.isPrivate),
      chatLog: incognitoLog(text),
      attachedImage: null,
      attachedFile: null,
      attachedContexts: [],
      ...NO_TRANSCRIPT,
      ...input
    }))
    cancelRuns(s.chatRuns.filter(r => r.isPrivate))
  },

  createNewSession: () => {
    const s = get()
    if (s.isPrivateSession) {
      s.clearPrivateChat("🕵️ Incognito session cleared. Your chats and web searches are never saved.")
      return
    }
    const newSession = {
      id: `session_${Date.now()}`,
      name: NEW_CHAT,
      log: [{ time: formatClock(), sender: "IRIS", text: "Hi! How can I help you today?", type: "system" }]
    }
    const sessions = trimSessions([...withOpenLog(s), newSession], newSession.id)
    saveSessions(sessions)
    saveActiveId(newSession.id)
    set(withGenerating(s, {
      sessions, activeSessionId: newSession.id, chatLog: newSession.log,
      attachedImage: null, attachedFile: null, attachedContexts: [], ...NO_TRANSCRIPT
    }))
  },

  loadSession: (id) => {
    const s = get()
    if (s.isPrivateSession || id === s.activeSessionId) return
    const sessions = withOpenLog(s)
    const found = sessions.find(x => x.id === id)
    if (!found) return
    saveSessions(sessions)
    saveActiveId(id)
    set(withGenerating(s, { sessions, activeSessionId: id, chatLog: found.log, ...NO_TRANSCRIPT }))
  },

  deleteSession: (id) => {
    const s = get()
    if (s.sessions.length <= 1) return
    const sessions = s.sessions.filter(x => x.id !== id)
    saveSessions(sessions)
    const patch = { sessions, chatRuns: s.chatRuns.filter(r => r.sessionId !== id) }
    if (s.activeSessionId === id) {
      saveActiveId(sessions[0].id)
      patch.activeSessionId = sessions[0].id
      patch[s.isPrivateSession ? '_savedChatLog' : 'chatLog'] = sessions[0].log
    }
    set(withGenerating(s, patch))
    cancelRuns(s.chatRuns.filter(r => r.sessionId === id))
  },

  burnIncognitoChat: () => {
    get().clearPrivateChat("🕵️ Incognito memory wiped. Nothing was saved to history or storage.", EMPTY_INPUT)
  },

  togglePrivate: (enableWebSearch = false) => {
    const s = get()
    if (!s.isPrivateSession) {
      s.persistSessions()
      set(withGenerating(get(), {
        isPrivateSession: true,
        privateRun: s.privateRun + 1,
        webSearchEnabled: enableWebSearch ? true : s.webSearchEnabled,
        _savedChatLog: s.chatLog,
        _savedInput: {
          textPrompt: s.textPrompt,
          attachedImage: s.attachedImage,
          attachedFile: s.attachedFile,
          attachedContexts: s.attachedContexts,
          webSearchEnabled: s.webSearchEnabled
        },
        ...EMPTY_INPUT,
        ...NO_TRANSCRIPT,
        chatLog: incognitoLog("🕵️ **Incognito Mode Active** — Your messages, images, and web searches in this session are completely private and will vanish as soon as you exit.")
      }))
    } else {
      const found = s.sessions.find(x => x.id === s.activeSessionId)
      set(withGenerating(s, {
        isPrivateSession: false,
        privateRun: s.privateRun + 1,
        chatRuns: s.chatRuns.filter(r => !r.isPrivate),
        _savedChatLog: null,
        _savedInput: null,
        ...EMPTY_INPUT,
        ...NO_TRANSCRIPT,
        ...(s._savedInput || {}),
        chatLog: s._savedChatLog || (found ? found.log : DEFAULT_LOG)
      }))
      cancelRuns(s.chatRuns.filter(r => r.isPrivate))
    }
  },
}))

if (typeof window !== 'undefined') {
  window.addEventListener('IRIS_SECURE_VAULT_HYDRATED', () => {
    try {
      useAssistantStore.getState().hydrateEncryptedSessions()
    } catch {}
  })
}
