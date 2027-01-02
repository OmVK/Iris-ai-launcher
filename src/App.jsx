import { useCallback, useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useShallow } from 'zustand/react/shallow'
import TopAppBar from './components/TopAppBar'
import BottomNavBar from './components/BottomNavBar'
import InteractiveWallpaper from './components/InteractiveWallpaper'
import TaskAlarmOverlay from './components/TaskAlarmOverlay'
import LiveVoiceFAB from './components/LiveVoiceFAB'
import GracefulDegradation from './components/GracefulDegradation'
import { ErrorBoundary } from './ErrorBoundary'
import { HOME_UNSEEN, drawerTravel, isDrawerSettling, setDrawerTouchable, setHomeTouchable, settleDrawerSheet, stopDrawerMotion } from './utils/drawerSheet'
import { connectMotionSettings, motionOn, readGestureOrigin } from './utils/motionOrigin'
import PowerSaveManager from './utils/PowerSaveManager'
import { askToRemoveLock, finishWithoutVault, openShortcutGuarded } from './utils/lockedLaunch'
import WallpaperManager from './utils/WallpaperManager'
import Home from './pages/Home'
import Drawer from './pages/Drawer'

const ChronoPinLock = lazy(() => import('./components/ChronoPinLock'))
const SetupWizard = lazy(() => import('./components/SetupWizard'))
const ArcSearch = lazy(() => import('./components/ArcSearch'))
const VaultExplorer = lazy(() => import('./components/VaultExplorer'))
const LiveConfigModal = lazy(() => import('./components/LiveConfigModal'))
const FeatureTour = lazy(() => import('./components/FeatureTour'))
const IrisVoiceOverlay = lazy(() => import('./components/IrisVoiceOverlay'))
const Widgets = lazy(LOADERS.widgets)
const Assistant = lazy(LOADERS.assistant)
const Settings = lazy(LOADERS.settings)
const IrisTools = lazy(LOADERS.iris_tools)
const PrivateVault = lazy(() => import('./pages/PrivateVault'))
const ZeroScreen = lazy(() => import('./components/ZeroScreen'))

import { useAppStore } from './stores/appStore'
import { useThemeStore } from './stores/themeStore'
import { useAIStore } from './stores/aiStore'
import { useAssistantStore } from './stores/assistantStore'
import { useAppsStore } from './stores/appsStore'
import { usePowerStore } from './stores/powerStore'

import useVoiceEngine from './hooks/useVoiceEngine'
import useAIBackend from './hooks/useAIBackend'
import useAppGestures from './hooks/useAppGestures'
import useAppEffects from './hooks/useAppEffects'
import useDailyJobs from './hooks/useDailyJobs'
import useThemeVars from './hooks/useThemeVars'
import usePageRouter from './hooks/usePageRouter'
import usePageMotion from './hooks/usePageMotion'
import usePageTouch from './hooks/usePageTouch'
import useNativeDrawerShell from './hooks/useNativeDrawerShell'
import { useNativeDrawerOn } from './utils/nativeDrawer'
import { registerOpenPicker } from './utils/openPicker'
import useWarmPages, { LOADERS } from './hooks/useWarmPages'
import { isNative, syncActivationConfig, consumePendingVoiceAssist, subscribeToVoiceAssistTrigger } from './components/LauncherPlugin'
import { dataUriToBlob } from './utils/wallpaperBlobUrl'

connectMotionSettings(() => {
  const { pageTransitionEffect, pageTransitionSpeed } = useThemeStore.getState()
  return { effect: pageTransitionEffect, speed: pageTransitionSpeed, allowed: !PowerSaveManager.shouldDisable('pageTransitions') }
})

const STANDING_PAGES = ['home', 'drawer', 'widgets', 'assistant', 'settings', 'iris_tools']
const READY_PAGES = ['iris_tools', 'settings']
const PAGE_EASINGS = {
  SMOOTH: 'cubic-bezier(0.25, 1, 0.5, 1)',
  CRISP: 'cubic-bezier(0, 0, 0.2, 1)',
  SPRING: 'cubic-bezier(0.32, 1.28, 0.42, 1)',
}

export default function App() {
  const { activePage, setActivePage, showChronoLock, setShowChronoLock, chronoTarget, setChronoTarget, isVaultUnlocked, setIsVaultUnlocked, showVaultExplorer, setShowVaultExplorer, vaultTab, setVaultTab, lockedApps, setAppLocked, showArcSearch, setShowArcSearch, isAppActive, setIsAppActive, setupComplete, setSetupComplete } = useAppStore(useShallow(s => ({ activePage: s.activePage, setActivePage: s.setActivePage, showChronoLock: s.showChronoLock, setShowChronoLock: s.setShowChronoLock, chronoTarget: s.chronoTarget, setChronoTarget: s.setChronoTarget, isVaultUnlocked: s.isVaultUnlocked, setIsVaultUnlocked: s.setIsVaultUnlocked, showVaultExplorer: s.showVaultExplorer, setShowVaultExplorer: s.setShowVaultExplorer, vaultTab: s.vaultTab, setVaultTab: s.setVaultTab, lockedApps: s.lockedApps, setAppLocked: s.setAppLocked, showArcSearch: s.showArcSearch, setShowArcSearch: s.setShowArcSearch, isAppActive: s.isAppActive, setIsAppActive: s.setIsAppActive, setupComplete: s.setupComplete, setSetupComplete: s.setSetupComplete })))
  const { themeColor, glassOpacity, wallpaper, hasCustomWallpaper, dpiScale, textSize, showAppLabels, use24HourClock, globalIconTheme, activeLiveWallpaper, pageTransitionEffect, pageTransitionSpeed, pageTransitionEasing, fullscreenActive, darkGlassTheme, wallpaperBlur, wallpaperVignette, setThemeColor, setGlassOpacity } = useThemeStore(useShallow(s => ({ themeColor: s.themeColor, glassOpacity: s.glassOpacity, wallpaper: s.wallpaper, hasCustomWallpaper: s.hasCustomWallpaper, dpiScale: s.dpiScale, textSize: s.textSize, showAppLabels: s.showAppLabels, use24HourClock: s.use24HourClock, globalIconTheme: s.globalIconTheme, activeLiveWallpaper: s.activeLiveWallpaper, pageTransitionEffect: s.pageTransitionEffect, pageTransitionSpeed: s.pageTransitionSpeed, pageTransitionEasing: s.pageTransitionEasing, fullscreenActive: s.fullscreenActive, darkGlassTheme: s.darkGlassTheme, wallpaperBlur: s.wallpaperBlur, wallpaperVignette: s.wallpaperVignette, setThemeColor: s.setThemeColor, setGlassOpacity: s.setGlassOpacity })))
  const wallpaperVersion = useThemeStore(s => s.wallpaperVersion)
  const dynamicPalette = useThemeStore(s => s.dynamicColorEnabled ? s.dynamicPalette : null)
  const { llmBackend, setLlmBackend, geminiKey, groqKey, voicePitch, voiceRate, assistantActivationMode, shakeSensitivity } = useAIStore(useShallow(s => ({ llmBackend: s.llmBackend, setLlmBackend: s.setLlmBackend, geminiKey: s.geminiKey, groqKey: s.groqKey, voicePitch: s.voicePitch, voiceRate: s.voiceRate, assistantActivationMode: s.assistantActivationMode, shakeSensitivity: s.shakeSensitivity })))
  const { isLiveVoice, isListening, showVoiceOverlay, setShowVoiceOverlay, showLiveConfigModal, setShowLiveConfigModal, liveSetupEngine, setLiveSetupEngine, liveSetupKey, setLiveSetupKey } = useAssistantStore(useShallow(s => ({ isLiveVoice: s.isLiveVoice, isListening: s.isListening, showVoiceOverlay: s.showVoiceOverlay, setShowVoiceOverlay: s.setShowVoiceOverlay, showLiveConfigModal: s.showLiveConfigModal, setShowLiveConfigModal: s.setShowLiveConfigModal, liveSetupEngine: s.liveSetupEngine, setLiveSetupEngine: s.setLiveSetupEngine, liveSetupKey: s.liveSetupKey, setLiveSetupKey: s.setLiveSetupKey })))
  const { installedApps, setInstalledApps, loadNativeApps, resetToDefaults } = useAppsStore(useShallow(s => ({ installedApps: s.installedApps, setInstalledApps: s.setInstalledApps, loadNativeApps: s.loadNativeApps, resetToDefaults: s.resetToDefaults })))
  const { powerSaveMode, setPowerSaveMode } = usePowerStore(useShallow(s => ({ powerSaveMode: s.powerSaveMode, setPowerSaveMode: s.setPowerSaveMode })))
  const [showFeatureTour, setShowFeatureTour] = useState(false)
  const [hasOpenedArcSearch, setHasOpenedArcSearch] = useState(false)

  useEffect(() => {
    if (showArcSearch) setHasOpenedArcSearch(true)
  }, [showArcSearch])
  const drawerSheetRef = useRef(null)
  const mainRef = useRef(null)
  const leavingPage = usePageMotion({ activePage, mainRef, isAppActive })
  const { warm: warmPages, visits } = useWarmPages({ activePage, leavingPage, isAppActive, powerSaveMode })
  const handleResetVault = useCallback(() => { setIsVaultUnlocked(false); setShowVaultExplorer(false) }, [setIsVaultUnlocked, setShowVaultExplorer])
  const handleLockApp = useCallback((packageId) => setAppLocked(packageId, true), [setAppLocked])
  const handleRemoveLock = (app) => {
    if (isVaultUnlocked) setAppLocked(app.packageId, false)
    else askToRemoveLock(app)
  }
  const handleFeatureTour = useCallback(() => setShowFeatureTour(true), [])

  useEffect(() => {
    const handler = (e) => {
      setShowVoiceOverlay(true)
      if (e?.detail?.initialCommand) {
        window.__iris_pending_wake_command = e.detail.initialCommand
      }
    }
    window.addEventListener('iris-trigger-assistant', handler)
    window.addEventListener('iris-activate-assistant', handler)

    const unsubNative = subscribeToVoiceAssistTrigger(() => {
      setShowVoiceOverlay(true)
    })

    const checkPendingAssist = () => {
      consumePendingVoiceAssist().then((res) => {
        if (res?.triggered) setShowVoiceOverlay(true)
      }).catch(() => {})
    }
    checkPendingAssist()
    window.addEventListener('focus', checkPendingAssist)
    const onVis = () => { if (!document.hidden) checkPendingAssist() }
    document.addEventListener('visibilitychange', onVis)

    return () => {
      window.removeEventListener('iris-trigger-assistant', handler)
      window.removeEventListener('iris-activate-assistant', handler)
      window.removeEventListener('focus', checkPendingAssist)
      document.removeEventListener('visibilitychange', onVis)
      unsubNative()
    }
  }, [setShowVoiceOverlay, isAppActive])

  useEffect(() => {
    syncActivationConfig(assistantActivationMode || 'SYSTEM_ASSIST', shakeSensitivity || 'NORMAL').catch(() => {})
  }, [assistantActivationMode, shakeSensitivity])

  useEffect(() => {
    if (assistantActivationMode !== 'WRIST_SHAKE' || isNative) return undefined
    let shakeHits = 0
    let firstShakeTs = 0
    let lastPeakTs = 0
    let lastTriggerTs = 0
    const threshold = shakeSensitivity === 'LIGHT' ? 11.5 : (shakeSensitivity === 'FIRM' ? 18.5 : 14.2)
    const requiredPeaks = shakeSensitivity === 'LIGHT' ? 1 : (shakeSensitivity === 'FIRM' ? 3 : 2)

    const onMotion = (e) => {
      if (document.hidden) return
      const acc = e.accelerationIncludingGravity
      if (!acc) return
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0)
      const delta = Math.abs(mag - 9.81)
      if (delta < threshold) return
      const now = Date.now()
      if (now - lastTriggerTs < 1600 || now - lastPeakTs < 130) return
      lastPeakTs = now
      if (shakeHits === 0 || now - firstShakeTs > 950) {
        shakeHits = 1
        firstShakeTs = now
      } else {
        shakeHits += 1
      }
      if (shakeHits >= requiredPeaks) {
        shakeHits = 0
        lastTriggerTs = now
        setShowVoiceOverlay(true)
      }
    }

    window.addEventListener('devicemotion', onMotion)

    return () => {
      window.removeEventListener('devicemotion', onMotion)
    }
  }, [assistantActivationMode, shakeSensitivity, setShowVoiceOverlay, isAppActive])

  useEffect(() => {
    if (isNative || assistantActivationMode !== 'HEY_IRIS' || !isAppActive || showVoiceOverlay || isListening || isLiveVoice) {
      return undefined
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) return undefined
    let stopped = false
    let recog = null
    let restartTimer = null

    const startWakeListener = () => {
      if (stopped || document.hidden) return
      try {
        recog = new SpeechRecognition()
        recog.continuous = true
        recog.interimResults = true
        recog.lang = 'en-US'
        recog.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = (event.results[i][0]?.transcript || '').toLowerCase().trim()
            const match = transcript.match(/\b(?:hey|hi|ok|okay|yo|wake up)\s+iris\b(.*)$/i)
            if (match) {
              stopped = true
              try { recog.stop() } catch {}
              const trailing = (match[1] || '').trim()
              if (trailing.length > 2) {
                window.__iris_pending_wake_command = trailing
              }
              setShowVoiceOverlay(true)
              return
            }
          }
        }
        recog.onend = () => {
          if (!stopped && !document.hidden) {
            restartTimer = setTimeout(startWakeListener, 700)
          }
        }
        recog.onerror = () => {
          if (!stopped && !document.hidden) {
            restartTimer = setTimeout(startWakeListener, 1500)
          }
        }
        recog.start()
      } catch {}
    }

    startWakeListener()
    return () => {
      stopped = true
      if (restartTimer) clearTimeout(restartTimer)
      try { if (recog) recog.stop() } catch {}
    }
  }, [assistantActivationMode, isAppActive, showVoiceOverlay, isListening, isLiveVoice, setShowVoiceOverlay])

  const voiceEngine = useVoiceEngine()
  const aiBackend = useAIBackend(voiceEngine.speakText)
  voiceEngine.setSubmitPrompt(aiBackend.submitPrompt)

  useThemeVars({ themeColor, dynamicPalette, glassOpacity, darkGlassTheme, textSize })
  useDailyJobs()
  useAppEffects({ isAppActive, setIsAppActive, setShowChronoLock, setShowVaultExplorer, setIsVaultUnlocked, setShowLiveConfigModal, setActivePage, loadNativeApps, lockedApps, fullscreenActive, isVaultUnlocked, powerSaveMode })
  const { handleLaunchApp, handleTriggerVault, handleTriggerChronoLock } = usePageRouter({ setActivePage, setChronoTarget, setShowChronoLock, setShowVaultExplorer })

  const { handleTouchStart, handleTouchMove, handleTouchEnd, handleTouchCancel } = useAppGestures({ activePage, setActivePage, setShowArcSearch, launchApp: handleLaunchApp, drawerSheetRef, mainRef })

  useEffect(() => {
    loadNativeApps()
    useAIStore.getState().loadKeys().catch(() => {})
  }, [loadNativeApps])

  useEffect(() => {
    const needsRoom = !showArcSearch && (activePage === 'assistant' || activePage === 'settings' || activePage === 'private' || activePage === 'iris_tools')
    import('./components/LauncherPlugin').then(({ setSoftInputMode }) => {
      setSoftInputMode(needsRoom ? 'adjustResize' : 'adjustNothing')
    }).catch(() => {})
  }, [activePage, showArcSearch])

  useEffect(() => {
    const schedule = typeof requestIdleCallback === 'function'
      ? (cb) => requestIdleCallback(cb, { timeout: 6000 })
      : (cb) => setTimeout(cb, 2500)
    const cancel = typeof cancelIdleCallback === 'function' ? cancelIdleCallback : clearTimeout
    const id = schedule(() => {
      Promise.all([import('./components/ArcSearch'), ...Object.values(LOADERS).map(load => load())])
        .then(() => { if (!PowerSaveManager.isEnabled()) setHasOpenedArcSearch(true) })
        .catch(() => {})
    })
    return () => cancel(id)
  }, [])

  useEffect(() => {
    if (!isAppActive) return
    const next = WallpaperManager.checkDailyRotation()
    if (next) useThemeStore.getState().setWallpaper(next)
  }, [isAppActive])

  const nativeDrawer = useNativeDrawerOn()
  useNativeDrawerShell({
    on: nativeDrawer, activePage, setActivePage, isAppActive, drawerSheetRef, mainRef,
    covered: showArcSearch || showVoiceOverlay || showChronoLock || showVaultExplorer || showLiveConfigModal || showFeatureTour || !setupComplete,
  })

  useEffect(() => {
    const sheetEl = drawerSheetRef.current
    const mainEl = mainRef.current
    if (!sheetEl || nativeDrawer) return
    const ease = pageTransitionEasing === 'SPRING'
      ? 'cubic-bezier(0.32, 1.28, 0.42, 1)'
      : pageTransitionEasing === 'CRISP'
        ? 'cubic-bezier(0, 0, 0.2, 1)'
        : 'cubic-bezier(0.22, 1, 0.36, 1)'
    const speed = Number(pageTransitionSpeed) || 260
    const wasOpen = sheetEl.dataset.drawerOpen === 'true'
    if (motionOn() && wasOpen !== (activePage === 'drawer') && sheetEl.dataset.drawerOpen) {
      const origin = (!wasOpen && readGestureOrigin()) || { kind: 'slide', x: 0, y: 1 }
      const travel = drawerTravel(origin)
      settleDrawerSheet(sheetEl, mainEl, { open: !wasOpen, from: wasOpen ? 0 : travel, vh: travel, origin })
    }
    if (activePage === 'drawer') {
      if (sheetEl.dataset.drawerOpen !== 'true') {
        stopDrawerMotion()
        if (mainEl) mainEl.style.transform = ''
        sheetEl.style.transformOrigin = ''
        sheetEl.dataset.drawerOpen = 'true'
        sheetEl.style.transition = `transform ${speed}ms ${ease}`
        sheetEl.style.transform = 'translate3d(0, 0, 0)'
      }
      setDrawerTouchable(sheetEl, true)
      if (mainEl) {
        if (!isDrawerSettling()) {
          mainEl.style.transition = 'opacity 140ms ease-out'
          mainEl.style.opacity = HOME_UNSEEN
        }
        setHomeTouchable(mainEl, false)
      }
    } else {
      if (sheetEl.dataset.drawerOpen !== 'false') {
        stopDrawerMotion()
        if (mainEl) mainEl.style.transform = ''
        sheetEl.style.transformOrigin = ''
        sheetEl.dataset.drawerOpen = 'false'
        sheetEl.style.transition = `transform ${Math.max(150, Math.round(speed * 0.85))}ms ${ease}`
        sheetEl.style.transform = 'translate3d(0, 100%, 0)'
      }
      setDrawerTouchable(sheetEl, false)
      if (mainEl) {
        if (!isDrawerSettling()) {
          mainEl.style.transition = 'opacity 140ms ease-out'
          mainEl.style.opacity = '1'
        }
        setHomeTouchable(mainEl, true)
      }
    }
  }, [activePage, pageTransitionEasing, pageTransitionSpeed, nativeDrawer])

  const handleUnlockSuccess = () => {
    if (!useAppStore.getState().showChronoLock) return
    setShowChronoLock(false)
    if (finishWithoutVault(chronoTarget)) { setChronoTarget(null); return }
    setIsVaultUnlocked(true)
    if (chronoTarget === 'private') {
      setActivePage('private')
    } else if (chronoTarget && typeof chronoTarget === 'object' && chronoTarget.packageId) {
      const target = chronoTarget
      if (target.shortcutId) openShortcutGuarded(target.packageId, target.shortcutId).then(({ launched }) => { if (!launched) handleLaunchApp(target) })
      else handleLaunchApp(target)
    } else if (chronoTarget !== 'chrono_key') {
      setShowVaultExplorer(true)
    }
    setChronoTarget(null)
  }

  usePageTouch(activePage, leavingPage)

  const closeSearch = useCallback(() => setShowArcSearch(false), [setShowArcSearch])
  useEffect(() => (showArcSearch ? registerOpenPicker(closeSearch) : undefined), [showArcSearch, closeSearch])
  const isHomeOrDrawer = activePage === 'home' || activePage === 'drawer'
  const pageEffect = pageTransitionEffect === 'GESTURE' || PowerSaveManager.shouldDisable('pageTransitions') ? 'none' : pageTransitionEffect.toLowerCase()
  const pageEase = PAGE_EASINGS[pageTransitionEasing] || PAGE_EASINGS.SMOOTH
  const pageClass = (page) => {
    const base = `absolute inset-0 flex flex-col min-h-0 overflow-hidden ${STANDING_PAGES.includes(page) ? 'page-standing' : ''}`
    if (page !== activePage && page !== leavingPage) return `${base} page-parked`
    const layer = leavingPage && page !== leavingPage ? 'z-10' : ''
    return `${base} page-transition-container effect-${pageEffect} ${layer}`
  }

  const renderSecondaryPage = (page) => {
    switch (page) {
      case 'home':
      case 'drawer':
      case 'widgets':
      case 'assistant':
        return null
      case 'settings':
        return <Settings geminiKey={geminiKey} setGeminiKey={useAIStore.getState().setGeminiKey}
          groqKey={groqKey} setGroqKey={useAIStore.getState().setGroqKey} isVaultUnlocked={isVaultUnlocked} onResetVault={handleResetVault}
          glassOpacity={glassOpacity} setGlassOpacity={setGlassOpacity} themeColor={themeColor} setThemeColor={setThemeColor}
          wallpaper={wallpaper} hasCustomWallpaper={hasCustomWallpaper}
          showAppLabels={showAppLabels}
          activeLiveWallpaper={activeLiveWallpaper}
          fullscreenActive={fullscreenActive}
          onResetApps={resetToDefaults} llmBackend={llmBackend} setLlmBackend={setLlmBackend}
          installedApps={installedApps} globalIconTheme={globalIconTheme}
          pageTransitionEffect={pageTransitionEffect}
          pageTransitionSpeed={pageTransitionSpeed}
          pageTransitionEasing={pageTransitionEasing}
          use24HourClock={use24HourClock}
          voicePitch={voicePitch} setVoicePitch={useAIStore.getState().setVoicePitch}
          voiceRate={voiceRate} setVoiceRate={useAIStore.getState().setVoiceRate}
          powerSaveMode={powerSaveMode} setPowerSaveMode={setPowerSaveMode}
          onTriggerFeatureTour={handleFeatureTour}
          isOpen={activePage === 'settings' && !leavingPage} />
      case 'iris_tools':
        return <IrisTools onNavigate={setActivePage} onTriggerChronoLock={handleTriggerChronoLock} onTriggerVault={handleTriggerVault} isOpen={activePage === 'iris_tools'} />
      case 'private':
        if (!isVaultUnlocked) {
          return (
            <div className="flex-1 flex flex-col h-page items-center justify-center bg-black/95 z-50">
              <ChronoPinLock
                onUnlockSuccess={() => setIsVaultUnlocked(true)}
                onClose={() => setActivePage('iris_tools')}
                source="private"
              />
            </div>
          )
        }
        return <PrivateVault onNavigate={setActivePage} />
      case 'zero_screen':
        return <ZeroScreen onNavigate={setActivePage} isAppActive={isAppActive} />
      default:
        return null
    }
  }

  useEffect(() => {
    const body = document.body
    if (!body) return
    body.style.background = wallpaper === 'SYSTEM' ? 'transparent' : '#020617'
    body.style.margin = '0'
  }, [wallpaper])

  const scale = (dpiScale || 100) / 100

  const [customWallpaperUrl, setCustomWallpaperUrl] = useState(null)

  useEffect(() => {
    let createdObjectUrl = null
    try {
      const raw = WallpaperManager.getActivePhoto(wallpaper)
      if (!raw) {
        setCustomWallpaperUrl(null)
        return undefined
      }
      if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('blob:')) {
        setCustomWallpaperUrl(raw)
        return undefined
      }
      const blob = dataUriToBlob(raw)
      if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        createdObjectUrl = URL.createObjectURL(blob)
        setCustomWallpaperUrl(createdObjectUrl)
      } else {
        setCustomWallpaperUrl(raw.startsWith('data:') ? raw : `data:image/jpeg;base64,${raw}`)
      }
    } catch {
      setCustomWallpaperUrl(null)
    }
    return () => {
      if (createdObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(createdObjectUrl) } catch {}
      }
    }
  }, [wallpaper, wallpaperVersion])

  const rootBgStyle = useMemo(() => {
    const g = {
      VOID: '#020617',
      CYBER: `radial-gradient(circle at center, rgba(15, 23, 42, 1) 0%, rgba(2, 6, 23, 1) 100%)`,
      GRID: `linear-gradient(to bottom, rgba(2, 6, 23, 1), rgba(15, 23, 42, 1))`,
      NEBULA: `radial-gradient(ellipse at top, rgba(30, 27, 75, 1) 0%, rgba(2, 6, 23, 1) 100%)`,
      AURORA: `linear-gradient(135deg, rgba(2, 6, 23, 1) 0%, rgba(6, 78, 59, 1) 50%, rgba(2, 6, 23, 1) 100%)`,
      FIBER: `linear-gradient(180deg, rgba(10, 14, 23, 1) 0%, rgba(20, 25, 35, 1) 50%, rgba(10, 14, 23, 1) 100%)`,
      OCEAN: `linear-gradient(180deg, rgba(0, 20, 40, 1) 0%, rgba(0, 10, 20, 1) 100%)`,
      SUNSET: `linear-gradient(180deg, rgba(40, 10, 20, 1) 0%, rgba(20, 5, 10, 1) 100%)`,
      FOREST: `linear-gradient(180deg, rgba(5, 20, 10, 1) 0%, rgba(2, 10, 5, 1) 100%)`,
      CUSTOM: 'transparent',
    }
    const getGrad = (type) => g[type] || '#020617'

    const bg = {}
    if ((wallpaper === 'CUSTOM' || wallpaper === 'SYSTEM') && customWallpaperUrl) {
      bg.backgroundImage = `url("${customWallpaperUrl}")`
      bg.backgroundSize = 'cover'
      bg.backgroundPosition = 'center'
      bg.backgroundRepeat = 'no-repeat'
    } else if (wallpaper === 'SYSTEM') {
      bg.background = 'transparent'
    } else if (wallpaper !== 'VOID') {
      bg.background = getGrad(wallpaper)
    } else {
      bg.background = getGrad('VOID')
    }
    return bg
  }, [wallpaper, customWallpaperUrl])

  const wallpaperOverlayStyle = useMemo(() => {
    const s = { ...rootBgStyle, position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }
    if (wallpaperBlur > 0) s.filter = `blur(${wallpaperBlur}px)`
    if (wallpaperVignette > 0) s.boxShadow = `inset 0 0 ${wallpaperVignette * 3}px rgba(0,0,0,${wallpaperVignette / 100})`
    return s
  }, [rootBgStyle, wallpaperBlur, wallpaperVignette])

  return (
    <div
      style={scale === 1 ? { width: '100vw', height: '100lvh', background: wallpaper === 'SYSTEM' ? 'transparent' : '#020617' } : { zoom: scale, width: `${100 / scale}vw`, height: `${100 / scale}lvh`, background: wallpaper === 'SYSTEM' ? 'transparent' : '#020617' }}
      className={`relative flex flex-col overflow-hidden transition-colors duration-300 interactive-glass h-full w-full text-on-surface font-mono selection:bg-primary-fixed-dim/30 ${PowerSaveManager.isEnabled() ? 'power-save-mode' : ''} ${darkGlassTheme ? 'dark-glass-theme' : ''}`}
      data-app-root
      onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd} onTouchCancel={handleTouchCancel}
    >
      <div data-wallpaper={activeLiveWallpaper && activeLiveWallpaper !== 'NONE' ? 'live' : 'still'} style={wallpaperOverlayStyle} />
      {!PowerSaveManager.shouldDisable('useWallpaper') && (
        <InteractiveWallpaper mode={activeLiveWallpaper} activePage={activePage} isAppActive={isAppActive} />
      )}
      {hasOpenedArcSearch && (
        <ErrorBoundary scope="ArcSearch" compact onReset={() => setShowArcSearch(false)}>
          <Suspense fallback={null}>
            <ArcSearch isOpen={showArcSearch} onClose={closeSearch} installedApps={installedApps} launchApp={handleLaunchApp} activePage={activePage} setActivePage={setActivePage} globalIconTheme={globalIconTheme} />
          </Suspense>
        </ErrorBoundary>
      )}
      <TaskAlarmOverlay setActivePage={setActivePage} />
      <TopAppBar title={activePage === 'home' ? 'IRIS-SYSTEM-OS' : `IRIS // ${activePage.toUpperCase()}`} activePage={activePage} use24HourClock={use24HourClock} isAppActive={isAppActive} powerSaveMode={powerSaveMode} onNavigate={setActivePage} />
      <main ref={mainRef} className="flex-1 flex flex-col overflow-hidden min-h-0 relative z-10" style={{ willChange: 'transform', backfaceVisibility: 'hidden', transform: 'translate3d(0, 0, 0)' }}>
        <div
          data-page="home"
          data-showing={activePage === 'home' && !leavingPage}
          className="absolute inset-0 flex flex-col min-h-0 overflow-hidden"
          style={isHomeOrDrawer || leavingPage === 'home' ? undefined : { contentVisibility: 'hidden', pointerEvents: 'none' }}
        >
          <Home
            onNavigate={setActivePage}
            onTriggerVault={handleTriggerVault}
            onTriggerChronoLock={handleTriggerChronoLock}
            isVaultUnlocked={isVaultUnlocked}
            installedApps={installedApps}
            setInstalledApps={setInstalledApps}
            lockedApps={lockedApps}
            onToggleAppLock={handleLockApp}
            use24HourClock={use24HourClock}
            showAppLabels={showAppLabels}
            globalIconTheme={globalIconTheme}
            isAppActive={isAppActive && activePage === 'home' && !leavingPage}
            powerSaveMode={powerSaveMode}
          />
        </div>
        {(warmPages.widgets || activePage === 'widgets' || leavingPage === 'widgets') && (
          <div
            data-page="widgets"
            aria-hidden={activePage !== 'widgets'}
            className={pageClass('widgets')}
            style={{
              '--page-transition-duration': `${pageTransitionSpeed}ms`,
              '--page-transition-easing': pageEase
            }}
          >
            <ErrorBoundary scope="Widgets" compact onReset={() => setActivePage('home')}>
              <Suspense fallback={null}>
                <Widgets isAppActive={isAppActive && activePage === 'widgets' && !leavingPage} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}
        {(warmPages.assistant || activePage === 'assistant' || leavingPage === 'assistant') && (
          <div
            data-page="assistant"
            aria-hidden={activePage !== 'assistant'}
            className={pageClass('assistant')}
            style={{
              '--page-transition-duration': `${pageTransitionSpeed}ms`,
              '--page-transition-easing': pageEase
            }}
          >
            <ErrorBoundary scope="Assistant" compact onReset={() => setActivePage('home')}>
              <Suspense fallback={null}>
                <Assistant
                  autoTriggerLive={false}
                  setAutoTriggerLive={() => {}}
                  onNavigate={setActivePage}
                  startVoiceInput={voiceEngine.startVoiceInput}
                  stopVoiceInput={voiceEngine.stopVoiceInput}
                  speakText={voiceEngine.speakText}
                  stopSpeaking={voiceEngine.stopSpeaking}
                  submitPrompt={aiBackend.submitPrompt}
                  stopGeneration={aiBackend.stopGeneration}
                  handleSaveLiveConfig={voiceEngine.handleSaveLiveConfig}
                  handleOpenLiveMode={voiceEngine.handleOpenLiveMode}
                  handleExitLiveModeOnly={voiceEngine.handleExitLiveModeOnly}
                  handleStopLiveModeCompletely={voiceEngine.handleStopLiveModeCompletely}
                  isAppActive={isAppActive && activePage === 'assistant' && !leavingPage}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}
        {READY_PAGES.filter(page => warmPages[page] || page === activePage || page === leavingPage).map(page => (
          <div key={`${page}-${visits[page]}`} data-page={page} aria-hidden={activePage !== page} className={pageClass(page)} style={{ '--page-transition-duration': `${pageTransitionSpeed}ms`, '--page-transition-easing': pageEase }}>
            <ErrorBoundary scope={page} compact onReset={() => setActivePage('home')}>
              <Suspense fallback={null}>
                {renderSecondaryPage(page)}
              </Suspense>
            </ErrorBoundary>
          </div>
        ))}
        {[leavingPage, activePage].filter((page, i, all) => page && !STANDING_PAGES.includes(page) && all.indexOf(page) === i).map(page => (
          <div key={page} data-page={page} className={pageClass(page)} style={{ '--page-transition-duration': `${pageTransitionSpeed}ms`, '--page-transition-easing': pageEase }}>
            <ErrorBoundary scope={page} compact onReset={() => setActivePage('home')}>
              <Suspense fallback={null}>
                {renderSecondaryPage(page)}
              </Suspense>
            </ErrorBoundary>
          </div>
        ))}
        <div data-home-shield className="absolute inset-0 z-[60] pointer-events-none" />
      </main>
      <div
        ref={drawerSheetRef}
        className="fixed inset-0 z-30 translate-y-full bg-transparent"
        style={{ willChange: 'transform', backfaceVisibility: 'hidden', contain: 'layout paint style', transform: 'translate3d(0, 100%, 0)' }}
      >
        <Drawer
          onNavigate={setActivePage}
          onTriggerChronoLock={handleTriggerChronoLock}
          onTriggerVault={handleTriggerVault}
          isVaultUnlocked={isVaultUnlocked}
          installedApps={installedApps}
          setInstalledApps={setInstalledApps}
          showAppLabels={showAppLabels}
          onToggleAppLock={handleLockApp}
          lockedApps={lockedApps}
          globalIconTheme={globalIconTheme}
          drawerSheetRef={drawerSheetRef}
          mainRef={mainRef}
          isAppActive={isAppActive}
        />
        <div data-drawer-shield className="absolute inset-0 z-[60]" />
      </div>
      <ErrorBoundary scope="VoiceOverlay" compact onReset={() => setShowVoiceOverlay(false)}>
        <Suspense fallback={null}>
          {showVoiceOverlay && (
            <IrisVoiceOverlay
              isVisible={showVoiceOverlay}
              onClose={() => setShowVoiceOverlay(false)}
              appsList={installedApps}
              isAppActive={isAppActive}
              onNavigate={setActivePage}
            />
          )}
        </Suspense>
      </ErrorBoundary>
      <BottomNavBar activePage={activePage} setActivePage={setActivePage} showAppLabels={showAppLabels} />
      <Suspense fallback={null}>
        <AnimatePresence>
          {showChronoLock && (
            <motion.div key="chrono-lock" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }} className="fixed inset-0 z-50">
              <ChronoPinLock onUnlockSuccess={handleUnlockSuccess} onClose={() => { setShowChronoLock(false); setChronoTarget(null) }} source={chronoTarget} />
            </motion.div>
          )}
          {showVaultExplorer && (
            <motion.div key="vault-explorer" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }} className="fixed inset-0 z-40">
              <VaultExplorer
                vaultTab={vaultTab} setVaultTab={setVaultTab} lockedApps={lockedApps} installedApps={installedApps}
                isVaultUnlocked={isVaultUnlocked} onRemoveLock={handleRemoveLock}
                onTriggerUnlock={(t) => { setChronoTarget(t); setShowChronoLock(true) }}
                onClose={() => setShowVaultExplorer(false)} onUnlock={setIsVaultUnlocked} onLaunchApp={handleLaunchApp}
              />
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {showLiveConfigModal && (
            <motion.div key="live-config-modal" initial={{ opacity: 0, scale: 0.94, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 8 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }} className="fixed inset-0 z-50">
              <LiveConfigModal
                liveSetupEngine={liveSetupEngine} setLiveSetupEngine={setLiveSetupEngine}
                liveSetupKey={liveSetupKey} setLiveSetupKey={setLiveSetupKey}
                onSave={voiceEngine.handleSaveLiveConfig} onClose={() => setShowLiveConfigModal(false)}
              />
            </motion.div>
          )}
          {showFeatureTour && (
            <motion.div key="feature-tour" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ type: 'spring', stiffness: 300, damping: 28 }} className="fixed inset-0 z-50">
              <FeatureTour onClose={() => setShowFeatureTour(false)} />
            </motion.div>
          )}
        </AnimatePresence>
        {!setupComplete && (
          <SetupWizard
            onComplete={(opts) => {
              setSetupComplete(true)
              if (opts?.startTour) setShowFeatureTour(true)
            }}
          />
        )}
      </Suspense>
      {isLiveVoice && activePage !== 'assistant' && (
        <LiveVoiceFAB isListening={isListening} onClick={() => setActivePage('assistant')} />
      )}
      <GracefulDegradation />
    </div>
  )
}
