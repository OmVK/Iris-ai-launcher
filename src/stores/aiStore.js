import { create } from 'zustand'
import { SecureStorage } from '../utils/secureStorage'
import { getLS } from '../utils/storage'
import { syncAIConfig, getAIConfig, syncActivationConfig, clearAIKeys } from '../components/LauncherPlugin'
import { currentBackend } from '../utils/backendChain'
import { useThemeStore } from './themeStore'
import { setAssistantGestureSlot } from '../utils/gestureMap'
import { refreshModels, spareModels } from '../utils/modelResolver'

const MODEL_KEYS = { GEMINI: 'gemini_model', GROQ: 'groq_model', NVIDIA: 'nvidia_model' }

const readPins = () => { try { return JSON.parse(localStorage.getItem('iris_model_choice')) || {} } catch { return {} } }

function syncStore(get) {
  const { llmBackend, geminiKey, groqKey, nvidiaKey, models } = get()
  const key = llmBackend === 'GROQ' ? groqKey : geminiKey
  const nvidiaModels = [models.NVIDIA, ...spareModels('NVIDIA')].filter(Boolean).slice(0, 5).join('\n')
  syncAIConfig(llmBackend, key, models.GEMINI, geminiKey, groqKey, models.GROQ, nvidiaKey, nvidiaModels).catch(() => {})
}

function syncKeyChange(name, value, get) {
  const cleared = value && value.trim() ? Promise.resolve() : clearAIKeys({ [name]: true })
  cleared.finally(() => {
    syncStore(get)
  })
}

export const useAIStore = create((set, get) => ({
  llmBackend: currentBackend(getLS('system_llm_backend', 'GEMINI')),
  geminiKey: '',
  groqKey: '',
  nvidiaKey: '',
  models: {
    GEMINI: getLS(MODEL_KEYS.GEMINI, 'gemini-flash-latest'),
    GROQ: getLS(MODEL_KEYS.GROQ, ''),
    NVIDIA: getLS(MODEL_KEYS.NVIDIA, ''),
  },
  pinnedModels: readPins(),
  keyProblems: {},
  voiceEnabled: getLS('iris_voice_enabled', 'true') !== 'false',
  voicePitch: (() => { try { const v = parseFloat(getLS('iris_voice_pitch', '1.0')); return isNaN(v) ? 1.0 : v } catch { return 1.0 } })(),
  voiceRate: (() => { try { const v = parseFloat(getLS('iris_voice_rate', '0.96')); return isNaN(v) ? 0.96 : v } catch { return 0.96 } })(),
  voiceTimbre: getLS('iris_voice_timbre', 'natural_female'),
  voiceEngineProvider: getLS('iris_voice_engine_provider', 'NATIVE'),
  assistantActivationMode: getLS('iris_assistant_activation_mode', 'SYSTEM_ASSIST'),
  wakeWordEnabled: getLS('iris_assistant_activation_mode', 'SYSTEM_ASSIST') === 'HEY_IRIS',
  shakeWakeEnabled: getLS('iris_assistant_activation_mode', 'SYSTEM_ASSIST') === 'WRIST_SHAKE',
  shakeSensitivity: getLS('iris_shake_sensitivity', 'NORMAL'),
  assistantWakeTarget: getLS('iris_assistant_wake_target', 'HOME_OVERLAY'),
  cartesiaKey: '',
  _keysLoaded: false,

  loadKeys: async () => {
    try {
      await SecureStorage.migrateAll()
    } catch {}
    let geminiKey = ''
    let groqKey = ''
    let nvidiaKey = ''
    let cartesiaKey = ''
    try {
      geminiKey = await SecureStorage.getItem('gemini_api_key') || localStorage.getItem('gemini_api_key') || ''
      groqKey = await SecureStorage.getItem('groq_api_key') || localStorage.getItem('groq_api_key') || ''
      nvidiaKey = await SecureStorage.getItem('nvidia_api_key') || ''
      cartesiaKey = await SecureStorage.getItem('cartesia_api_key') || localStorage.getItem('cartesia_api_key') || ''
    } catch {}

    if (!geminiKey || !groqKey) {
      try {
        const nativeCfg = await getAIConfig()
        if (!geminiKey && nativeCfg?.geminiKey) {
          geminiKey = nativeCfg.geminiKey
          SecureStorage.setItem('gemini_api_key', geminiKey).catch(() => {})
        }
        if (!groqKey && nativeCfg?.groqKey) {
          groqKey = nativeCfg.groqKey
          SecureStorage.setItem('groq_api_key', groqKey).catch(() => {})
        }
      } catch {}
    }

    set({ geminiKey, groqKey, nvidiaKey, cartesiaKey, _keysLoaded: true })
    syncStore(get)
    syncActivationConfig(get().assistantActivationMode, get().shakeSensitivity).catch(() => {})

    refreshModels('GEMINI', geminiKey)
    refreshModels('GROQ', groqKey)
    refreshModels('NVIDIA', nvidiaKey)
  },

  setLlmBackend: (saved) => {
    const v = currentBackend(saved)
    localStorage.setItem('system_llm_backend', v)
    set({ llmBackend: v })
    syncStore(get)
  },
  setGeminiKey: (v) => {
    const prev = get().geminiKey
    set({ geminiKey: v })
    SecureStorage.setItem('gemini_api_key', v).catch(() => {
      set({ geminiKey: prev })
    })
    syncKeyChange('gemini', v, get)
    get().setKeyProblem('GEMINI', '')
    refreshModels('GEMINI', v, { force: true })
  },
  setGroqKey: (v) => {
    const prev = get().groqKey
    set({ groqKey: v })
    SecureStorage.setItem('groq_api_key', v).catch(() => {
      set({ groqKey: prev })
    })
    syncKeyChange('groq', v, get)
    get().setKeyProblem('GROQ', '')
    refreshModels('GROQ', v, { force: true })
  },
  setNvidiaKey: async (v) => {
    const key = (v || '').trim()
    set({ nvidiaKey: key })
    get().setKeyProblem('NVIDIA', '')
    syncKeyChange('nvidia', key, get)
    await SecureStorage.setItem('nvidia_api_key', key)
    refreshModels('NVIDIA', key, { force: true })
  },
  setCartesiaKey: (v) => {
    const trimmed = (v || '').trim()
    set({ cartesiaKey: trimmed })
    SecureStorage.setItem('cartesia_api_key', trimmed).catch(() => {})
    localStorage.removeItem('cartesia_api_key')
  },
  setVoiceEngineProvider: (v) => { localStorage.setItem('iris_voice_engine_provider', v); set({ voiceEngineProvider: v }) },
  setModel: (provider, model, pinned = false) => {
    const pinnedModels = { ...get().pinnedModels, [provider]: pinned }
    localStorage.setItem(MODEL_KEYS[provider], model)
    localStorage.setItem('iris_model_choice', JSON.stringify(pinnedModels))
    set({ models: { ...get().models, [provider]: model }, pinnedModels })
    syncStore(get)
  },
  setKeyProblem: (provider, message, testedKey) => {
    const savedKey = { GEMINI: get().geminiKey, GROQ: get().groqKey }[provider]
    if (testedKey && savedKey && testedKey.trim() !== savedKey.trim()) return
    if ((get().keyProblems[provider] || '') === message) return
    set({ keyProblems: { ...get().keyProblems, [provider]: message } })
  },
  setVoiceEnabled: (v) => {
    localStorage.setItem('iris_voice_enabled', v)
    localStorage.setItem('assistant_tts_enabled', String(v))
    set({ voiceEnabled: v })
  },
  setVoicePitch: (v) => { localStorage.setItem('iris_voice_pitch', v); set({ voicePitch: v }) },
  setVoiceRate: (v) => { localStorage.setItem('iris_voice_rate', v); set({ voiceRate: v }) },
  setVoiceTimbre: (v) => { localStorage.setItem('iris_voice_timbre', v); set({ voiceTimbre: v }) },
  setAssistantActivationMode: (mode) => {
    const isHeyIris = mode === 'HEY_IRIS'
    const isShake = mode === 'WRIST_SHAKE'
    localStorage.setItem('iris_assistant_activation_mode', mode)
    localStorage.setItem('iris_wake_word_enabled', String(isHeyIris))
    localStorage.setItem('iris_shake_wake_enabled', String(isShake))
    useThemeStore.getState().setDockHoldAssistant(mode === 'DOCK_HOLD')
    if (mode !== 'HOME_GESTURE') setAssistantGestureSlot(null)
    set({
      assistantActivationMode: mode,
      wakeWordEnabled: isHeyIris,
      shakeWakeEnabled: isShake,
    })
    syncActivationConfig(mode, get().shakeSensitivity).catch(() => {})
  },
  setWakeWordEnabled: (v) => {
    const mode = v ? 'HEY_IRIS' : 'SYSTEM_ASSIST'
    get().setAssistantActivationMode(mode)
  },
  setShakeWakeEnabled: (v) => {
    const mode = v ? 'WRIST_SHAKE' : 'SYSTEM_ASSIST'
    get().setAssistantActivationMode(mode)
  },
  setShakeSensitivity: (v) => {
    localStorage.setItem('iris_shake_sensitivity', v)
    set({ shakeSensitivity: v })
    syncActivationConfig(get().assistantActivationMode, v).catch(() => {})
  },
  setAssistantWakeTarget: (v) => { localStorage.setItem('iris_assistant_wake_target', v); set({ assistantWakeTarget: v }) },
}))
