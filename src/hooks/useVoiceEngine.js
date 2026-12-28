import { useEffect, useRef, useCallback } from 'react'
import { registerPlugin } from '@capacitor/core'
import { useAssistantStore } from '../stores/assistantStore'
import { useAIStore } from '../stores/aiStore'
import { useAppStore } from '../stores/appStore'
import { SecureStorage } from '../utils/secureStorage'
import { getCartesiaKey, stopCartesiaAudio, speakCartesia } from '../utils/cartesiaTTS'
import { speakPiper } from '../utils/piperTTS'
import HapticFeedback from '../utils/HapticFeedback'
import {
  speakTextNative,
  stopSpeakingNative,
  setVoiceSettingsNative,
  stopAudio,
  checkAndRequestPermission,
  addVoiceAssistListener,
  consumePendingVoiceAssist,
  playActivationTone,
  isNative
} from '../components/LauncherPlugin'

const NativeLauncher = registerPlugin('LauncherPlugin')

const WAKE_WORD_PREFIX_REGEX = /\b(?:hey|hi|okay|ok|yo|hello|oh|ay|eh|hay|hair|he|a|o)\s*(?:iris|irish|irene|aries|siri|aires|airis|virus|eres|eyes|is|i\s*r\s*i\s*s)\b[,.!?\s]*(.*)/i
const WAKE_WORD_DIRECT_REGEX = /^\s*(?:iris|irish|airis|aires)\b[,.!?\s]*(.*)/i

function extractWakeWordQuery(text) {
  if (!text || typeof text !== 'string') return null
  const m1 = text.match(WAKE_WORD_PREFIX_REGEX)
  if (m1) return (m1[1] || '').trim()
  const m2 = text.match(WAKE_WORD_DIRECT_REGEX)
  if (m2) return (m2[1] || '').trim()
  return null
}

let recognition = null
try {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (SpeechRecognition) {
    recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.lang = 'en-US'
    recognition.interimResults = true
  }
} catch (e) {
  console.warn("SpeechRecognition initialization failed:", e)
}

export default function useVoiceEngine() {
  const {
    isListening, setIsListening,
    isSpeaking, setIsSpeaking,
    isLiveVoice, setIsLiveVoice,
    setChatLog,
    setShowLiveConfigModal,
    liveSetupEngine, setLiveSetupEngine,
    liveSetupKey, setLiveSetupKey,
    setActiveUserTranscript,
    setTextPrompt,
  } = useAssistantStore()

  const {
    voiceEnabled,
    setLlmBackend,
    voicePitch,
    voiceRate,
    voiceTimbre,
    wakeWordEnabled,
    shakeWakeEnabled,
    shakeSensitivity,
  } = useAIStore()
  const { isAppActive, setActivePage } = useAppStore()

  const lastTtsTextRef = useRef('')
  const ttsRequestIdRef = useRef(0)
  const isListeningRef = useRef(false)
  const isLiveVoiceRef = useRef(false)
  const isSpeakingRef = useRef(false)
  const isWakeLoopRunningRef = useRef(false)
  const finishSpeakingTimerRef = useRef(null)
  const mountedRef = useRef(true)
  const submitPromptRef = useRef(null)
  const backendIsGeneratingRef = useRef(false)
  const backendAbortRef = useRef(null)
  const startVoiceInputRef = useRef(null)
  const lastActivateTimeRef = useRef(0)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (finishSpeakingTimerRef.current) {
        clearTimeout(finishSpeakingTimerRef.current)
        finishSpeakingTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => { isListeningRef.current = isListening }, [isListening])
  useEffect(() => { isLiveVoiceRef.current = isLiveVoice }, [isLiveVoice])
  useEffect(() => { isSpeakingRef.current = isSpeaking }, [isSpeaking])

  useEffect(() => {
    if (!isNative) return
    const partialListener = NativeLauncher.addListener('onSpeechPartial', (data) => {
      if (!mountedRef.current || !isListeningRef.current) return
      if (data?.text) {
        if (isLiveVoiceRef.current) {
          setActiveUserTranscript(data.text)
        } else {
          setTextPrompt(data.text)
        }
      }
    })
    return () => {
      if (typeof partialListener?.then === 'function') partialListener.then(l => l.remove()).catch(() => {})
      else partialListener?.remove?.()
    }
  }, [setActiveUserTranscript, setTextPrompt])

  const startWebRecognition = useCallback(() => {
    if (!recognition) return false
    try {
      let finalTranscript = ''
      recognition.onstart = () => {
        if (!mountedRef.current) return
        isListeningRef.current = true
        setIsListening(true)
      }
      recognition.onresult = (event) => {
        let interim = ''
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript
          else interim += event.results[i][0].transcript
        }
        const txt = (finalTranscript || interim).trim()
        if (txt && mountedRef.current) {
          if (isLiveVoiceRef.current) setActiveUserTranscript(txt)
          else setTextPrompt(txt)
        }
      }
      recognition.onerror = (ev) => {
        isListeningRef.current = false
        setIsListening(false)
        if (isLiveVoiceRef.current && ev?.error === 'no-speech' && !isSpeakingRef.current && mountedRef.current) {
          finishSpeakingTimerRef.current = setTimeout(() => {
            if (mountedRef.current && isLiveVoiceRef.current && !isSpeakingRef.current && !isListeningRef.current) {
              startVoiceInputRef.current?.()
            }
          }, 450)
        }
      }
      recognition.onend = () => {
        isListeningRef.current = false
        setIsListening(false)
        const cleaned = finalTranscript.trim()
        if (cleaned && submitPromptRef.current) {
          submitPromptRef.current(cleaned)
        }
      }
      recognition.start()
      return true
    } catch (e) {
      console.warn('[IRIS] Web Speech start failed:', e)
      return false
    }
  }, [setActiveUserTranscript, setIsListening, setTextPrompt])

  const stopVoiceInput = useCallback(() => {
    isListeningRef.current = false
    setIsListening(false)
    if (isNative) {
      NativeLauncher.stopOfflineSpeech().catch(() => { })
    }
    if (recognition) {
      try { recognition.stop() } catch { }
    }
  }, [setIsListening])

  const startVoiceInput = useCallback(async () => {
    if (isListeningRef.current) {
      stopVoiceInput()
      return
    }
    isWakeLoopRunningRef.current = false
    try {
      const perm = await checkAndRequestPermission('RECORD_AUDIO')
      if (perm && !perm.granted) return
    } catch (_) { }

    window.speechSynthesis?.cancel()
    stopSpeakingNative().catch(() => { })
    setIsSpeaking(false)
    lastTtsTextRef.current = ''

    if (isNative) {
      try {
        await NativeLauncher.stopOfflineSpeech().catch(() => { })
        isListeningRef.current = true
        setIsListening(true)
        const res = await NativeLauncher.startOfflineSpeech()
        isListeningRef.current = false
        setIsListening(false)
        const spokenText = (res?.text || '').trim()
        if (spokenText) {
          if (submitPromptRef.current) {
            submitPromptRef.current(spokenText)
          } else {
            setTextPrompt(spokenText)
          }
        } else if (isLiveVoiceRef.current && mountedRef.current && !isSpeakingRef.current) {
          setTimeout(() => {
            if (isLiveVoiceRef.current && !isSpeakingRef.current && !isListeningRef.current) {
              startVoiceInputRef.current?.()
            }
          }, 400)
        }
        return
      } catch (err) {
        console.warn('[IRIS] Native speech recognition fallback to WebSpeech:', err)
        isListeningRef.current = false
        setIsListening(false)
      }
    }

    startWebRecognition()
  }, [setIsListening, setIsSpeaking, setTextPrompt, startWebRecognition, stopVoiceInput])

  useEffect(() => {
    startVoiceInputRef.current = startVoiceInput
  }, [startVoiceInput])

  const finishSpeaking = useCallback(() => {
    if (finishSpeakingTimerRef.current) clearTimeout(finishSpeakingTimerRef.current)
    if (!mountedRef.current) return
    isSpeakingRef.current = false
    setIsSpeaking(false)
    if (isLiveVoiceRef.current) {
      finishSpeakingTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) return
        if (isLiveVoiceRef.current && !isSpeakingRef.current && !isListeningRef.current) {
          startVoiceInputRef.current?.()
        }
      }, 350)
    }
  }, [setIsSpeaking])

  const stopSpeaking = useCallback((abortGeneration = true) => {
    ttsRequestIdRef.current += 1
    lastTtsTextRef.current = ''
    window.speechSynthesis?.cancel()
    stopCartesiaAudio()
    stopSpeakingNative().catch(() => { })
    if (window._isNativeCartesiaAudioPlaying) {
      stopAudio().catch(() => { })
      window._isNativeCartesiaAudioPlaying = false
    }
    isSpeakingRef.current = false
    setIsSpeaking(false)
    if (abortGeneration) {
      if (backendAbortRef.current?.current) {
        backendAbortRef.current.current.abort()
        backendAbortRef.current.current = null
      }
      if (backendIsGeneratingRef.current) backendIsGeneratingRef.current.current = false
      useAssistantStore.getState().setIsGenerating(false)
    }
  }, [setIsSpeaking])

  const speakText = useCallback(async (rawText, forceSpeak = false) => {
    if (!rawText || (!voiceEnabled && !forceSpeak && !isLiveVoiceRef.current)) return
    const text = String(rawText)
      .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
      .replace(/[*#_`~>]/g, '')
      .trim()
    if (!text) return
    if (text === lastTtsTextRef.current && isSpeakingRef.current) return

    stopSpeaking(false)
    const requestId = ttsRequestIdRef.current
    lastTtsTextRef.current = text
    isSpeakingRef.current = true
    setIsSpeaking(true)

    if (isListeningRef.current) {
      stopVoiceInput()
    }

    const { voiceEngineProvider: currentProvider, cartesiaKey: storeKey } = useAIStore.getState()
    const activeKey = storeKey || await getCartesiaKey()
    if (ttsRequestIdRef.current !== requestId || !mountedRef.current) return

    // 1. PROVIDER: CARTESIA
    if (currentProvider === 'CARTESIA' && activeKey) {
      try {
        const ok = await speakCartesia(text, voiceTimbre, activeKey)
        if (ttsRequestIdRef.current !== requestId || !mountedRef.current) return
        if (ok) {
          finishSpeaking()
          return
        }
      } catch (e) {
        if (ttsRequestIdRef.current !== requestId || !mountedRef.current) return
        console.warn("[IRIS Cartesia Exception]", e)
      }
    }

    // 2. PROVIDER: PIPER
    if (currentProvider === 'PIPER') {
      const piperSuccess = await speakPiper(text, voiceTimbre)
      if (ttsRequestIdRef.current !== requestId || !mountedRef.current) return
      if (piperSuccess) {
        finishSpeaking()
        return
      }
    }

    let pitchMod = 1.0
    if (voiceTimbre === 'narrator') pitchMod = 0.85
    const effectivePitch = Math.max(0.1, Math.min(2.0, voicePitch * pitchMod))

    // 3. PROVIDER: NATIVE (Android Google TTS)
    if (currentProvider === 'NATIVE' || (isNative && currentProvider !== 'WEB')) {
      try {
        if (setVoiceSettingsNative) setVoiceSettingsNative(voicePitch, voiceRate, voiceTimbre)
        await speakTextNative(text)
        if (ttsRequestIdRef.current !== requestId || !mountedRef.current) return
        finishSpeaking()
        return
      } catch (e) {
        if (ttsRequestIdRef.current !== requestId || !mountedRef.current) return
        console.warn('[IRIS] Native TTS speak failed, falling back to Web Speech:', e)
      }
    }

    if (!window.speechSynthesis) { finishSpeaking(); return }

    try {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      const voices = window.speechSynthesis.getVoices()

      let selectedVoice = null
      if (voiceTimbre === 'british_female') {
        selectedVoice = voices.find(v => v.lang.startsWith('en-GB') && (v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('hazel') || v.name.toLowerCase().includes('victoria') || v.name.toLowerCase().includes('emma'))) ||
          voices.find(v => v.lang.startsWith('en-GB'))
      } else if (voiceTimbre === 'british_male') {
        selectedVoice = voices.find(v => v.lang.startsWith('en-GB') && (v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('george') || v.name.toLowerCase().includes('oliver'))) ||
          voices.find(v => v.lang.startsWith('en-GB'))
      } else if (voiceTimbre === 'natural_male' || voiceTimbre === 'narrator') {
        selectedVoice = voices.find(v => v.lang.startsWith('en') && (v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david') || v.name.toLowerCase().includes('guy') || v.name.toLowerCase().includes('george')))
      } else {
        selectedVoice = voices.find(v => v.name.includes("Google US English") && v.name.includes("Natural")) ||
          voices.find(v => v.name.includes("Natural") || v.name.includes("Aria") || v.name.includes("Samantha")) ||
          voices.find(v => v.lang.startsWith("en-US")) ||
          voices.find(v => v.lang.startsWith("en")) ||
          voices[0]
      }

      if (selectedVoice) utterance.voice = selectedVoice
      utterance.pitch = effectivePitch
      utterance.rate = voiceRate
      utterance.onend = finishSpeaking
      utterance.onerror = finishSpeaking
      window.speechSynthesis.speak(utterance)
    } catch (err) {
      console.warn('[IRIS] SpeechSynthesis error:', err)
      finishSpeaking()
    }
  }, [voicePitch, voiceRate, voiceTimbre, voiceEnabled, finishSpeaking, setIsSpeaking, stopSpeaking, stopVoiceInput])

  const requestMicrophonePermission = useCallback(async () => {
    try {
      const perm = await checkAndRequestPermission('RECORD_AUDIO')
      if (!perm) return true
      return perm.granted
    } catch (_) {
      return true
    }
  }, [])

  const handleOpenLiveMode = useCallback(async () => {
    const hasPermission = await requestMicrophonePermission()
    if (!hasPermission) return
    isWakeLoopRunningRef.current = false
    isLiveVoiceRef.current = true
    setIsLiveVoice(true)
    await speakText("I'm listening.", true)
  }, [speakText, requestMicrophonePermission, setIsLiveVoice])

  const handleExitLiveModeOnly = useCallback(() => {
    stopSpeaking()
    isLiveVoiceRef.current = false
    setIsLiveVoice(false)
    stopVoiceInput()
  }, [stopSpeaking, stopVoiceInput, setIsLiveVoice])

  const handleStopLiveModeCompletely = useCallback(() => {
    stopSpeaking()
    isLiveVoiceRef.current = false
    setIsLiveVoice(false)
    stopVoiceInput()
    setChatLog(prev => prev.filter(item => !item.loading))
  }, [stopSpeaking, stopVoiceInput, setChatLog, setIsLiveVoice])

  const activateAssistant = useCallback((inlineQuery = '') => {
    const now = Date.now()
    if (now - lastActivateTimeRef.current < 600) return
    lastActivateTimeRef.current = now
    playActivationTone().catch(() => {})
    HapticFeedback.double()
    const currentPage = useAppStore.getState().activePage
    if (currentPage === 'assistant') {
      if (inlineQuery && inlineQuery.length >= 2 && submitPromptRef.current) {
        isLiveVoiceRef.current = true
        setIsLiveVoice(true)
        submitPromptRef.current(inlineQuery)
      } else {
        setTimeout(() => {
          handleOpenLiveMode()
        }, 80)
      }
    } else {
      window.dispatchEvent(new CustomEvent('iris-trigger-assistant', {
        detail: inlineQuery && inlineQuery.length >= 2 ? { initialCommand: inlineQuery } : {}
      }))
    }
  }, [handleOpenLiveMode, setIsLiveVoice])

  // System-wide Digital Assistant Trigger (ACTION_ASSIST / VOICE_COMMAND / Quick Settings Tile),
  // Home Gesture / Dock Hold Trigger ('iris-activate-assistant'), & Incoming Call Hands-Free Auto-Wake
  useEffect(() => {
    const onCustomActivate = (e) => {
      activateAssistant(e?.detail?.initialCommand || '')
    }
    window.addEventListener('iris-activate-assistant', onCustomActivate)

    if (!isNative) {
      return () => window.removeEventListener('iris-activate-assistant', onCustomActivate)
    }

    consumePendingVoiceAssist().then((res) => {
      if (res?.triggered) activateAssistant('')
    }).catch(() => {})

    const handle = addVoiceAssistListener(() => {
      activateAssistant('')
    })

    return () => {
      window.removeEventListener('iris-activate-assistant', onCustomActivate)
      if (handle && typeof handle.remove === 'function') handle.remove()
      else if (handle && typeof handle.then === 'function') handle.then(h => h?.remove?.()).catch(() => {})
    }
  }, [activateAssistant, setActivePage])

  // Release any active SpeechRecognizer immediately when app goes to background or screen turns off
  useEffect(() => {
    if (!isAppActive && isNative) {
      isListeningRef.current = false
      setIsListening(false)
      NativeLauncher.stopOfflineSpeech().catch(() => {})
    }
  }, [isAppActive, setIsListening])

  // Independent Option 1: Zero-Mic Wrist Shake / Flick to Activate
  useEffect(() => {
    if (!isNative || !shakeWakeEnabled || !isAppActive) return

    let lastTriggerTs = 0
    let shakeHits = 0
    let lastHitTs = 0

    // Distinct 3-tier physics calibration:
    // LIGHT  = 1 gentle wrist flick (linear accel > 7.2 m/s²)
    // NORMAL = 2 medium back-and-forth shakes (linear accel > 14.5 m/s², 110ms+ apart)
    // FIRM   = 3 strong vigorous shakes (linear accel > 23.5 m/s², 110ms+ apart)
    const config =
      shakeSensitivity === 'LIGHT'
        ? { threshold: 7.2, requiredSwings: 1, windowMs: 600 }
        : shakeSensitivity === 'FIRM'
          ? { threshold: 23.5, requiredSwings: 3, windowMs: 1000 }
          : { threshold: 14.5, requiredSwings: 2, windowMs: 800 }

    const onDeviceMotion = (e) => {
      if (
        document.hidden ||
        isListeningRef.current ||
        isSpeakingRef.current ||
        isLiveVoiceRef.current ||
        window.__iris_offline_assistant_active
      ) {
        return
      }

      let linearMag = 0
      const pureAcc = e.acceleration
      if (pureAcc && (pureAcc.x !== null || pureAcc.y !== null || pureAcc.z !== null)) {
        linearMag = Math.sqrt((pureAcc.x || 0) ** 2 + (pureAcc.y || 0) ** 2 + (pureAcc.z || 0) ** 2)
      } else {
        const accG = e.accelerationIncludingGravity
        if (!accG) return
        const totalMag = Math.sqrt((accG.x || 0) ** 2 + (accG.y || 0) ** 2 + (accG.z || 0) ** 2)
        linearMag = Math.abs(totalMag - 9.81)
      }

      const now = Date.now()
      if (now - lastTriggerTs < 3200) return

      if (linearMag > config.threshold) {
        // Ignore duplicate 60Hz samples from the same single swing peak (< 115ms)
        if (now - lastHitTs < 115) return
        if (now - lastHitTs > config.windowMs) {
          shakeHits = 0
        }
        shakeHits += 1
        lastHitTs = now

        if (shakeHits >= config.requiredSwings) {
          shakeHits = 0
          lastTriggerTs = now
          activateAssistant('')
        }
      }
    }

    window.addEventListener('devicemotion', onDeviceMotion, { passive: true })
    return () => {
      window.removeEventListener('devicemotion', onDeviceMotion)
    }
  }, [shakeWakeEnabled, shakeSensitivity, isAppActive, activateAssistant])

  // Independent Option 2: "Hey Iris" / "Hi Iris" Voice Wake Word Standby (Only runs when explicitly enabled)
  useEffect(() => {
    if (!isNative || !wakeWordEnabled || !isAppActive) {
      isWakeLoopRunningRef.current = false
      if (isNative && !isListeningRef.current && !isLiveVoiceRef.current && !window.__iris_offline_assistant_active) {
        NativeLauncher.stopOfflineSpeech().catch(() => {})
      }
      return
    }

    let cancelled = false
    let partialTriggered = false
    let partialDebounceTimer = null
    let latestInlineQuery = ''
    isWakeLoopRunningRef.current = true

    let activateTimer = null
    const wakePartialListener = NativeLauncher.addListener('onSpeechPartial', (data) => {
      if (cancelled || partialTriggered || isListeningRef.current || isSpeakingRef.current || isLiveVoiceRef.current || window.__iris_offline_assistant_active) return
      const partial = (data?.text || '').trim()
      if (!partial) return
      const inlineQuery = extractWakeWordQuery(partial)
      if (inlineQuery !== null) {
        latestInlineQuery = inlineQuery
        if (partialDebounceTimer) clearTimeout(partialDebounceTimer)
        partialDebounceTimer = setTimeout(() => {
          if (cancelled || partialTriggered || isListeningRef.current || isSpeakingRef.current || isLiveVoiceRef.current || window.__iris_offline_assistant_active) return
          partialTriggered = true
          const cmdToRun = latestInlineQuery
          latestInlineQuery = ''
          NativeLauncher.stopOfflineSpeech().catch(() => {})
          if (activateTimer) clearTimeout(activateTimer)
          activateTimer = setTimeout(() => {
            if (!cancelled) activateAssistant(cmdToRun)
          }, 140)
        }, inlineQuery.length === 0 ? 500 : 850)
      }
    })

    const runWakeLoop = async () => {
      let consecutiveErrors = 0
      while (!cancelled && mountedRef.current && useAIStore.getState().wakeWordEnabled && useAppStore.getState().isAppActive) {
        if (
          document.hidden ||
          isListeningRef.current ||
          isSpeakingRef.current ||
          isLiveVoiceRef.current ||
          window.__iris_offline_assistant_active
        ) {
          await new Promise(r => setTimeout(r, 850))
          continue
        }

        partialTriggered = false
        latestInlineQuery = ''
        try {
          const res = await NativeLauncher.startOfflineSpeech()
          consecutiveErrors = 0
          if (partialDebounceTimer) {
            clearTimeout(partialDebounceTimer)
            partialDebounceTimer = null
          }
          if (cancelled || partialTriggered || !useAIStore.getState().wakeWordEnabled) {
            await new Promise(r => setTimeout(r, 750))
            continue
          }
          const transcript = (res?.text || '').trim()
          const inlineQuery = extractWakeWordQuery(transcript)
          if (inlineQuery !== null) {
            activateAssistant(inlineQuery)
            await new Promise(r => setTimeout(r, 1500))
          }
        } catch {
          consecutiveErrors = Math.min(consecutiveErrors + 1, 5)
        }
        const backoffMs = consecutiveErrors === 0 ? 600 : Math.min(5000, 600 * Math.pow(2, consecutiveErrors - 1))
        await new Promise(r => setTimeout(r, backoffMs))
      }
    }

    runWakeLoop()

    return () => {
      cancelled = true
      isWakeLoopRunningRef.current = false
      if (partialDebounceTimer) clearTimeout(partialDebounceTimer)
      if (activateTimer) clearTimeout(activateTimer)
      if (typeof wakePartialListener?.then === 'function') wakePartialListener.then(l => l.remove()).catch(() => {})
      else wakePartialListener?.remove?.()
      if (!isListeningRef.current && !isLiveVoiceRef.current && !window.__iris_offline_assistant_active) {
        NativeLauncher.stopOfflineSpeech().catch(() => {})
      }
    }
  }, [wakeWordEnabled, isAppActive, activateAssistant])

  const isLiveConfigured = useCallback(() => {
    const { llmBackend, geminiKey, groqKey } = useAIStore.getState()
    if (llmBackend === 'OLLAMA' || llmBackend === 'ONDEVICE') return true
    if (llmBackend === 'GEMINI') return !!geminiKey
    if (llmBackend === 'GROQ') return !!groqKey
    if (llmBackend === 'NVIDIA') return localStorage.getItem('iris_has_nvidia_key') === 'true'
    return false
  }, [])

  const handleEngageLiveClick = useCallback(async () => {
    if (isLiveConfigured()) {
      handleOpenLiveMode()
    } else {
      const { llmBackend: backend } = useAIStore.getState()
      setLiveSetupEngine(backend)
      const keyMap = { GEMINI: 'gemini_api_key', GROQ: 'groq_api_key', NVIDIA: 'nvidia_api_key' }
      const storedKey = await SecureStorage.getItem(keyMap[backend] || '')
      setLiveSetupKey(storedKey || '')
      setShowLiveConfigModal(true)
    }
  }, [isLiveConfigured, handleOpenLiveMode, setLiveSetupEngine, setLiveSetupKey, setShowLiveConfigModal])

  const handleSaveLiveConfig = useCallback(async () => {
    localStorage.setItem('system_llm_backend', liveSetupEngine)
    setLlmBackend(liveSetupEngine)
    if (liveSetupEngine === 'GEMINI') await SecureStorage.setItem('gemini_api_key', liveSetupKey.trim())
    else if (liveSetupEngine === 'GROQ') await SecureStorage.setItem('groq_api_key', liveSetupKey.trim())
    else if (liveSetupEngine === 'NVIDIA') {
      const trimmed = liveSetupKey.trim()
      await SecureStorage.setItem('nvidia_api_key', trimmed)
      localStorage.setItem('iris_has_nvidia_key', trimmed ? 'true' : 'false')
    }
    if (liveSetupEngine === 'GEMINI') useAIStore.getState().setGeminiKey(liveSetupKey.trim())
    else if (liveSetupEngine === 'GROQ') useAIStore.getState().setGroqKey(liveSetupKey.trim())
    setShowLiveConfigModal(false)
    setTimeout(() => handleOpenLiveMode(), 200)
  }, [liveSetupEngine, liveSetupKey, handleOpenLiveMode, setLlmBackend, setShowLiveConfigModal])

  const setSubmitPrompt = useCallback((fn, isGenRef, abortRef) => {
    submitPromptRef.current = fn
    if (isGenRef) backendIsGeneratingRef.current = isGenRef
    if (abortRef) backendAbortRef.current = abortRef
  }, [])

  const submitPrompt = useCallback((prompt) => {
    if (submitPromptRef.current) submitPromptRef.current(prompt)
  }, [])

  return {
    startVoiceInput,
    stopVoiceInput,
    speakText,
    stopSpeaking,
    handleOpenLiveMode,
    handleExitLiveModeOnly,
    handleStopLiveModeCompletely,
    isLiveConfigured,
    handleEngageLiveClick,
    handleSaveLiveConfig,
    submitPrompt,
    setSubmitPrompt,
    submitPromptRef,
    recognition,
  }
}
