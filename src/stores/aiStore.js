import { create } from 'zustand'
import { SecureStorage } from '../utils/secureStorage'
import { getLS } from '../utils/storage'
import { syncAIConfig, getAIConfig, syncActivationConfig } from '../components/LauncherPlugin'
import { fetchLiveGeminiModels, fetchLiveGroqModels, isDiscontinuedGeminiModel, sanitizeGeminiModelId } from '../utils/modelResolver'

function getInitialGeminiModel() {
  const saved = getLS('gemini_model', 'gemini-2.5-flash')
  if (!saved || isDiscontinuedGeminiModel(saved)) {
    try { localStorage.setItem('gemini_model', 'gemini-2.5-flash') } catch {}
    return 'gemini-2.5-flash'
  }
  return sanitizeGeminiModelId(saved)
}

function syncToNative(backend, geminiKey, groqKey, model, groqModel) {
  const key = backend === 'GROQ' ? groqKey : geminiKey
  syncAIConfig(backend, key, model, geminiKey, groqKey, groqModel).catch(() => {})
}

export const useAIStore = create((set, get) => ({
  llmBackend: getLS('system_llm_backend', 'GEMINI'),
  geminiKey: '',
  groqKey: '',
  geminiModel: getInitialGeminiModel(),
  groqModel: getLS('groq_model', 'llama-3.3-70b-versatile'),
  voiceEnabled: getLS('iris_voice_enabled', 'true') !== 'false',
  voicePitch: (() => { try { const v = parseFloat(getLS('iris_voice_pitch', '1.0')); return isNaN(v) ? 1.0 : v } catch { return 1.0 } })(),
  voiceRate: (() => { try { const v = parseFloat(getLS('iris_voice_rate', '0.96')); return isNaN(v) ? 0.96 : v } catch { return 0.96 } })(),
  voiceTimbre: getLS('iris_voice_timbre', 'natural_female'),
  voiceEngineProvider: getLS('iris_voice_engine_provider', 'NATIVE'),
  assistantActivationMode: getLS('iris_assistant_activation_mode', 'SYSTEM_ASSIST'),
  wakeWordEnabled: getLS('iris_assistant_activation_mode', 'SYSTEM_ASSIST') === 'HEY_IRIS',
  shakeWakeEnabled: getLS('iris_assistant_activation_mode', 'SYSTEM_ASSIST') === 'WRIST_SHAKE',
  shakeSensitivity: getLS('iris_shake_sensitivity', 'NORMAL'),
  callAutoWakeEnabled: getLS('iris_call_auto_wake', 'true') !== 'false',
  assistantWakeTarget: getLS('iris_assistant_wake_target', 'HOME_OVERLAY'),
  cartesiaKey: '',
  _keysLoaded: false,

  loadKeys: async () => {
    try {
      await SecureStorage.migrateAll()
    } catch {}
    let geminiKey = ''
    let groqKey = ''
    let cartesiaKey = ''
    try {
      geminiKey = await SecureStorage.getItem('gemini_api_key') || localStorage.getItem('gemini_api_key') || ''
      groqKey = await SecureStorage.getItem('groq_api_key') || localStorage.getItem('groq_api_key') || ''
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

    set({ geminiKey, groqKey, cartesiaKey, _keysLoaded: true })
    syncToNative(get().llmBackend, geminiKey, groqKey, get().geminiModel, get().groqModel)
    syncActivationConfig(get().assistantActivationMode, get().shakeSensitivity).catch(() => {})

    // Automatically sync live models & purge discontinued models in the background
    if (geminiKey) {
      fetchLiveGeminiModels(geminiKey).then((list) => {
        if (Array.isArray(list) && list.length > 0 && !list.includes(get().geminiModel)) {
          get().setGeminiModel(list[0])
        }
      }).catch(() => {})
    }
    if (groqKey) {
      fetchLiveGroqModels(groqKey).then((list) => {
        if (Array.isArray(list) && list.length > 0 && !list.includes(get().groqModel)) {
          get().setGroqModel(list[0])
        }
      }).catch(() => {})
    }
  },

  setLlmBackend: (v) => {
    localStorage.setItem('system_llm_backend', v)
    set({ llmBackend: v })
    syncToNative(v, get().geminiKey, get().groqKey, get().geminiModel, get().groqModel)
  },
  setGeminiKey: (v) => {
    const prev = get().geminiKey
    set({ geminiKey: v })
    SecureStorage.setItem('gemini_api_key', v).catch(() => {
      set({ geminiKey: prev })
    })
    syncToNative(get().llmBackend, v, get().groqKey, get().geminiModel, get().groqModel)
    if (v && v.trim()) {
      fetchLiveGeminiModels(v).then((list) => {
        if (Array.isArray(list) && list.length > 0 && !list.includes(get().geminiModel)) {
          get().setGeminiModel(list[0])
        }
      }).catch(() => {})
    }
  },
  setGroqKey: (v) => {
    const prev = get().groqKey
    set({ groqKey: v })
    SecureStorage.setItem('groq_api_key', v).catch(() => {
      set({ groqKey: prev })
    })
    syncToNative(get().llmBackend, get().geminiKey, v, get().geminiModel, get().groqModel)
    if (v && v.trim()) {
      fetchLiveGroqModels(v).then((list) => {
        if (Array.isArray(list) && list.length > 0 && !list.includes(get().groqModel)) {
          get().setGroqModel(list[0])
        }
      }).catch(() => {})
    }
  },
  setCartesiaKey: (v) => {
    const trimmed = (v || '').trim()
    set({ cartesiaKey: trimmed })
    SecureStorage.setItem('cartesia_api_key', trimmed).catch(() => {})
    localStorage.removeItem('cartesia_api_key')
  },
  setVoiceEngineProvider: (v) => { localStorage.setItem('iris_voice_engine_provider', v); set({ voiceEngineProvider: v }) },
  setGeminiModel: (v) => {
    const cleanModel = sanitizeGeminiModelId(v)
    localStorage.setItem('gemini_model', cleanModel)
    set({ geminiModel: cleanModel })
    syncToNative(get().llmBackend, get().geminiKey, get().groqKey, cleanModel, get().groqModel)
  },
  setGroqModel: (v) => {
    localStorage.setItem('groq_model', v)
    set({ groqModel: v })
    syncToNative(get().llmBackend, get().geminiKey, get().groqKey, get().geminiModel, v)
  },
  setVoiceEnabled: (v) => { localStorage.setItem('iris_voice_enabled', v); set({ voiceEnabled: v }) },
  setVoicePitch: (v) => { localStorage.setItem('iris_voice_pitch', v); set({ voicePitch: v }) },
  setVoiceRate: (v) => { localStorage.setItem('iris_voice_rate', v); set({ voiceRate: v }) },
  setVoiceTimbre: (v) => { localStorage.setItem('iris_voice_timbre', v); set({ voiceTimbre: v }) },
  setAssistantActivationMode: (mode) => {
    const isHeyIris = mode === 'HEY_IRIS'
    const isShake = mode === 'WRIST_SHAKE'
    localStorage.setItem('iris_assistant_activation_mode', mode)
    localStorage.setItem('iris_wake_word_enabled', String(isHeyIris))
    localStorage.setItem('iris_shake_wake_enabled', String(isShake))
    localStorage.setItem('iris_dock_hold_assistant', String(mode === 'DOCK_HOLD'))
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
  setCallAutoWakeEnabled: (v) => { localStorage.setItem('iris_call_auto_wake', String(!!v)); set({ callAutoWakeEnabled: !!v }) },
  setAssistantWakeTarget: (v) => { localStorage.setItem('iris_assistant_wake_target', v); set({ assistantWakeTarget: v }) },
}))
