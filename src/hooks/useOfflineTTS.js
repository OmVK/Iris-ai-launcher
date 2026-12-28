import { useEffect, useRef } from 'react'
import { registerPlugin } from '@capacitor/core'
import { useAIStore } from '../stores/aiStore'
import { useAssistantStore } from '../stores/assistantStore'
import { getCartesiaKey, speakCartesia, stopCartesiaAudio } from '../utils/cartesiaTTS'
import { speakPiper } from '../utils/piperTTS'
import { speakTextNative as pluginSpeakNative, setVoiceSettingsNative, stopAudio, isNative } from '../components/LauncherPlugin'

const LauncherPlugin = registerPlugin('LauncherPlugin')

export default function useOfflineTTS({ speechInterruptRef }) {
  const activeAudioRef = useRef(null)
  const audioContextRef = useRef(null)
  const analyserRef = useRef(null)
  const canvasRef = useRef(null)
  const ttsResolvers = useRef(new Map())
  const audioQueueRef = useRef([])
  const isPlayingRef = useRef(false)
  const idleTimerRef = useRef(null)
  const safetyTimerRef = useRef(null)
  const objectUrlsRef = useRef([])
  const ttsRequestIdRef = useRef(0)

  // Cleanup audio resources on unmount (no idle 60fps rAF loop when no canvas is attached)
  useEffect(() => {
    const audioRef = activeAudioRef
    return () => {
      ttsRequestIdRef.current += 1
      useAssistantStore.getState().setIsSpeaking(false)
      if (audioRef.current) audioRef.current.pause()
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => { })
        audioContextRef.current = null
        analyserRef.current = null
      }
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current)
      objectUrlsRef.current.forEach(url => URL.revokeObjectURL(url))
      objectUrlsRef.current = []
    }
  }, [])

  const clearIdleTimer = () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current)
      idleTimerRef.current = null
    }
  }

  const speakTextNative = (text, onAudioStart) => {
    return new Promise((resolve) => {
      (async () => {
        if (speechInterruptRef.current) return resolve()
        if (!useAIStore.getState().voiceEnabled || localStorage.getItem('assistant_tts_enabled') === 'false') {
          const readTime = Math.max(1500, text.length * 50)
          if (onAudioStart) onAudioStart()
          setTimeout(resolve, readTime)
          return
        }
        clearIdleTimer()
        useAssistantStore.getState().setIsSpeaking(true)
        const jobId = Date.now().toString() + Math.random()

        if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current)
        safetyTimerRef.current = setTimeout(() => {
          useAssistantStore.getState().setIsSpeaking(false)
          ttsResolvers.current.delete(jobId)
          resolve()
        }, 30000)

        const wrappedResolve = () => {
          if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current)
          ttsResolvers.current.delete(jobId)
          useAssistantStore.getState().setIsSpeaking(false)
          resolve()
        }
        ttsResolvers.current.set(jobId, { resolve: wrappedResolve })

        const { voiceTimbre, voicePitch, voiceRate, voiceEngineProvider, cartesiaKey: storeKey } = useAIStore.getState()
        let pitchMod = 1.0
        if (voiceTimbre === 'narrator') pitchMod = 0.85
        const effectivePitch = Math.max(0.1, Math.min(2.0, voicePitch * pitchMod))

        if (onAudioStart) onAudioStart()

        const requestId = ++ttsRequestIdRef.current
        const resolveIfStale = () => {
          ttsResolvers.current.delete(jobId)
          resolve()
        }
        const safeResolve = () => {
          if (ttsRequestIdRef.current !== requestId) {
            resolveIfStale()
            return
          }
          wrappedResolve()
        }

        // 1. PROVIDER: CARTESIA
        if (voiceEngineProvider === 'CARTESIA') {
          const activeKey = storeKey || await getCartesiaKey()
          if (ttsRequestIdRef.current !== requestId) { resolveIfStale(); return }
          if (activeKey) {
            try {
              const ok = await speakCartesia(text, voiceTimbre, activeKey)
              if (ttsRequestIdRef.current !== requestId) { resolveIfStale(); return }
              if (ok) {
                wrappedResolve()
                return
              }
            } catch (e) {
              if (ttsRequestIdRef.current !== requestId) { resolveIfStale(); return }
              console.error("[Home Assistant Cartesia Error]", e)
            }
          }
        }

        // 2. PROVIDER: PIPER
        if (voiceEngineProvider === 'PIPER') {
          const piperSuccess = await speakPiper(text, voiceTimbre)
          if (ttsRequestIdRef.current !== requestId) { resolveIfStale(); return }
          if (piperSuccess) {
            wrappedResolve()
            return
          }
        }

        // 3. PROVIDER: NATIVE (Android Google TTS)
        if (voiceEngineProvider === 'NATIVE' || (isNative && voiceEngineProvider !== 'WEB')) {
          try {
            setVoiceSettingsNative(voicePitch, voiceRate, voiceTimbre)
            pluginSpeakNative(text).then(safeResolve).catch(safeResolve)
          } catch (_) { safeResolve() }
        } else if ('speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel()
            const u = new SpeechSynthesisUtterance(text)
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
            if (selectedVoice) u.voice = selectedVoice
            u.pitch = effectivePitch
            u.rate = voiceRate
            u.onend = () => wrappedResolve()
            u.onerror = () => wrappedResolve()
            window.speechSynthesis.speak(u)
          } catch (_) { wrappedResolve() }
        } else {
          setTimeout(wrappedResolve, 1000)
        }
      })()
    })
  }

  const stopSpeakingNative = () => {
    ttsRequestIdRef.current += 1
    useAssistantStore.getState().setIsSpeaking(false)
    audioQueueRef.current = []
    isPlayingRef.current = false
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current)
      safetyTimerRef.current = null
    }
    if (activeAudioRef.current) { activeAudioRef.current.pause() }
    try { window.speechSynthesis?.cancel() } catch (_) { }
    try { stopCartesiaAudio() } catch (_) { }
    if (window._isNativeCartesiaAudioPlaying) {
      try { stopAudio().catch(() => { }) } catch (_) { }
      window._isNativeCartesiaAudioPlaying = false
    }
    try { LauncherPlugin.stopSpeakingNative()?.catch?.(() => { }) } catch (_) { }
    ttsResolvers.current.forEach(state => state.resolve())
    ttsResolvers.current.clear()
  }

  return { speakTextNative, stopSpeakingNative, canvasRef, activeAudioRef, ttsResolvers }
}
