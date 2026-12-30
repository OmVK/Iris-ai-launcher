import { memo, useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useThemeStore } from '../stores/themeStore'
import { useAssistantStore } from '../stores/assistantStore'
import { useAppStore } from '../stores/appStore'
import { useNotificationStore } from '../stores/notificationStore'
import HapticFeedback from '../utils/HapticFeedback'
import { pickDockTabs } from '../utils/dockTabs'
import { pickUpDock, playDock, stopDock } from '../utils/dockSpring'
import { setGestureOrigin } from '../utils/motionOrigin'

function BottomNavBar({ activePage, setActivePage, showAppLabels = true }) {
  const { dockColumns, dockBackground, dockHoldAssistant } = useThemeStore(useShallow(s => ({ dockColumns: s.dockColumns, dockBackground: s.dockBackground, dockHoldAssistant: s.dockHoldAssistant })))
  const { isListening, isSpeaking, isGenerating, showVoiceOverlay } = useAssistantStore(useShallow(s => ({ isListening: s.isListening, isSpeaking: s.isSpeaking, isGenerating: s.isGenerating, showVoiceOverlay: s.showVoiceOverlay })))
  const activeGlow = useNotificationStore(s => s.activeGlow)
  const hasUpdate = useAppStore(s => Boolean(s.updateInfo))
  const updateDotTab = hasUpdate && activePage !== 'home' && activePage !== 'settings' ? 'settings' : null
  const [collapsed, setCollapsed] = useState(false)
  const collapseTimer = useRef(null)
  const navRef = useRef(null)
  const pillBgRef = useRef(null)
  const collapsedLayerRef = useRef(null)
  const expandedLayerRef = useRef(null)
  const holdTimerRef = useRef(null)

  const isAiActive = isListening || isSpeaking || isGenerating || showVoiceOverlay

  const tabs = useMemo(() => [
    { id: 'home', label: 'Home', icon: 'home_app_logo', filled: true },
    { id: 'widgets', label: 'Widgets', icon: 'widgets', filled: false },
    { id: 'assistant', label: 'Iris AI', icon: 'smart_toy', filled: true, center: true },
    { id: 'iris_tools', label: 'IRIS', icon: 'deployed_code', filled: false },
    { id: 'settings', label: 'Settings', icon: 'settings', filled: true }
  ], [])

  const startCollapseTimer = useCallback(() => {
    if (collapseTimer.current) clearTimeout(collapseTimer.current)
    collapseTimer.current = setTimeout(() => setCollapsed(true), 4000)
  }, [])

  useEffect(() => {
    startCollapseTimer()
    return () => { if (collapseTimer.current) clearTimeout(collapseTimer.current) }
  }, [activePage, startCollapseTimer])

  useEffect(() => {
    if (collapsed) return
    const handleClickOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setCollapsed(true)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [collapsed])

  const handleExpand = useCallback(() => {
    HapticFeedback.light()
    setCollapsed(false)
    startCollapseTimer()
  }, [startCollapseTimer])

  const tabsToRender = pickDockTabs(tabs, dockColumns)
  
  const expWidth = 360
  const expHeight = 68
  const colWidth = tabsToRender.length * 36
  const colHeight = 32

  const activeWidth = collapsed ? colWidth : expWidth
  const activeHeight = collapsed ? colHeight : expHeight
  const activeRadius = collapsed ? 20 : 34

  const springStateRef = useRef({
    initialized: false,
    w: activeWidth,
    h: activeHeight,
    r: activeRadius,
    sx: 1,
    sy: 1,
    ty: 0,
    vw: 0,
    vh: 0,
    vr: 0,
    vsx: 0,
    vsy: 0,
    vty: 0,
    targetW: activeWidth,
    targetH: activeHeight,
    targetR: activeRadius,
    prevCollapsed: collapsed,
    prevAiActive: isAiActive,
    prevActivePage: activePage,
    run: null,
    previous: null,
  })

  const bounceDock = useCallback(() => {
    playDock(
      springStateRef.current,
      { pill: pillBgRef.current, compact: collapsedLayerRef.current, expanded: expandedLayerRef.current },
      { width: expWidth, height: expHeight, compact: colHeight },
    )
  }, [colHeight, expHeight, expWidth])

  useEffect(() => {
    const s = springStateRef.current
    if (!s.initialized) {
      s.initialized = true
      s.w = activeWidth
      s.h = activeHeight
      s.r = activeRadius
      s.targetW = activeWidth
      s.targetH = activeHeight
      s.targetR = activeRadius
      s.prevCollapsed = collapsed
      s.prevAiActive = isAiActive
      s.prevActivePage = activePage
      return
    }

    pickUpDock(s)
    if (collapsed !== s.prevCollapsed) {
      if (!collapsed) {
        // Expanding from compact pill -> full dock: upward & outward liquid spring burst
        s.vw += 540
        s.vh += 360
        s.vsx += 1.35
        s.vsy += 1.55
        s.vty -= 85
      } else {
        // Collapsing from full dock -> compact pill: crisp inward cushion
        s.vw -= 380
        s.vh -= 280
        s.vsx -= 0.95
        s.vsy -= 1.15
        s.vty += 60
      }
    }

    if (isAiActive !== s.prevAiActive) {
      s.vsx += isAiActive ? 1.15 : -0.75
      s.vsy += isAiActive ? 1.25 : -0.85
      s.vty += isAiActive ? -65 : 45
    }

    if (activePage !== s.prevActivePage && !collapsed) {
      // Tactile micro-spring bounce when switching tabs
      s.vsx += 0.92
      s.vsy -= 0.78
      s.vty -= 48
    }

    s.prevCollapsed = collapsed
    s.prevAiActive = isAiActive
    s.prevActivePage = activePage
    s.targetW = activeWidth
    s.targetH = activeHeight
    s.targetR = activeRadius

    bounceDock()
  }, [activeWidth, activeHeight, activeRadius, collapsed, isAiActive, activePage, bounceDock])

  useEffect(() => {
    const s = springStateRef.current
    return () => {
      stopDock(s)
    }
  }, [])

  const handleNavClick = useCallback((id) => {
    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false
      return
    }
    if (isSwiping.current) {
      isSwiping.current = false
      return
    }
    HapticFeedback.light()
    const s = springStateRef.current
    if (s.initialized && id === activePage) {
      pickUpDock(s)
      s.vsx += 0.92
      s.vsy -= 0.78
      s.vty -= 48
      bounceDock()
    }
    setActivePage(id)
    startCollapseTimer()
  }, [activePage, setActivePage, startCollapseTimer, bounceDock])

  const getDockBgStyle = () => {
    if (isAiActive) {
      return {
        background: 'rgba(6, 10, 20, 0.58)',
        backdropFilter: 'blur(14px) saturate(165%)',
        WebkitBackdropFilter: 'blur(14px) saturate(165%)',
      }
    }
    if (activePage === 'drawer' && dockBackground !== 'none' && dockBackground !== 'solid') {
      return { background: 'rgba(8, 12, 22, 0.93)' }
    }
    switch(dockBackground) {
      case 'none': return { background: 'transparent' }
      case 'solid': return { background: 'rgba(12, 16, 28, 1)' }
      case 'gradient': return {
        background: 'linear-gradient(135deg, rgba(var(--primary-rgb), 0.14), rgba(6, 10, 20, 0.68))',
        backdropFilter: 'blur(14px) saturate(165%)',
        WebkitBackdropFilter: 'blur(14px) saturate(165%)',
      }
      case 'blur':
      default: return {
        background: collapsed ? 'rgba(8, 12, 22, 0.72)' : 'rgba(6, 10, 20, 0.62)',
        backdropFilter: 'blur(14px) saturate(165%)',
        WebkitBackdropFilter: 'blur(14px) saturate(165%)',
      }
    }
  }

  const touchStartX = useRef(null)
  const touchStartY = useRef(null)
  const isSwiping = useRef(false)
  const holdTriggeredRef = useRef(false)

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  const handleTouchStart = useCallback((e) => {
    touchStartX.current = e.touches[0].clientX
    touchStartY.current = e.touches[0].clientY
    isSwiping.current = false
    holdTriggeredRef.current = false
    clearHoldTimer()

    // 1. If dock hold assistant is disabled in settings, do not start hold timer
    const isDockHoldActive = dockHoldAssistant || localStorage.getItem('iris_assistant_activation_mode') === 'DOCK_HOLD'
    if (!isDockHoldActive) return

    // 2. Bottom safe area exclusion: ignore hold gesture only in the bottom 10px navigation bar edge
    const screenH = typeof window !== 'undefined' ? window.innerHeight : 800
    if (touchStartY.current > screenH - 10) return

    holdTimerRef.current = setTimeout(() => {
      holdTriggeredRef.current = true
      HapticFeedback.double()
      window.dispatchEvent(new CustomEvent('iris-activate-assistant'))
    }, 850)
  }, [dockHoldAssistant])

  const handleTouchMove = useCallback((e) => {
    if (touchStartX.current === null || touchStartY.current === null) return
    const currentX = e.touches[0].clientX
    const currentY = e.touches[0].clientY
    const dx = Math.abs(currentX - touchStartX.current)
    const dy = Math.abs(currentY - touchStartY.current)
    if (dx > 10 || dy > 10) {
      clearHoldTimer()
      isSwiping.current = true
    }
  }, [])

  const handleTouchEnd = useCallback((e) => {
    clearHoldTimer()
    if (touchStartX.current === null) return
    const touchEndX = e.changedTouches[0].clientX
    const diff = touchStartX.current - touchEndX

    if (Math.abs(diff) > 30) {
      isSwiping.current = true
      setGestureOrigin(diff > 0 ? 'swipe_left' : 'swipe_right')
      e.stopPropagation() // Prevent global app gestures
      const currentIndex = tabs.findIndex(t => t.id === activePage)
      if (diff > 0 && currentIndex < tabs.length - 1) {
        setActivePage(tabs[currentIndex + 1].id)
      } else if (diff < 0 && currentIndex > 0) {
        setActivePage(tabs[currentIndex - 1].id)
      }
      startCollapseTimer()
    }
    touchStartX.current = null
    touchStartY.current = null
  }, [activePage, setActivePage, startCollapseTimer, tabs])

  const handleDockClick = useCallback(() => {
    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false
      return
    }
    if (isSwiping.current) {
      isSwiping.current = false
      return
    }
    handleExpand()
  }, [handleExpand])

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 flex justify-center pointer-events-none"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 14px))' }}
    >
        <div
          ref={navRef}
          onTouchStart={e => { e.stopPropagation(); handleTouchStart(e) }}
          onTouchMove={e => { e.stopPropagation(); handleTouchMove(e) }}
          onTouchEnd={e => { e.stopPropagation(); handleTouchEnd(e) }}
          className="pointer-events-none relative flex items-end justify-center"
          style={{
            width: `${expWidth}px`,
            height: `${expHeight}px`,
          }}
        >
        <div
          ref={pillBgRef}
          className={`dock-glass pointer-events-none absolute bottom-0 left-0 right-0 overflow-hidden island-morph ${
            collapsed ? 'is-collapsed' : ''
          } ${isAiActive ? 'animate-aurora-dock-breathe' : ''}`}
          style={{
            ...getDockBgStyle(),
            width: `${expWidth}px`,
            height: `${expHeight}px`,
            transformOrigin: 'bottom center',
            willChange: 'transform',
            border: isAiActive
              ? '1.5px solid rgba(var(--primary-rgb), 0.95)'
              : (activeGlow
                ? `1px solid ${activeGlow.color}`
                : (dockBackground === 'none' ? 'none' : '1px solid rgba(255, 255, 255, 0.1)')),
            boxShadow: isAiActive
              ? '0 -10px 38px rgba(var(--primary-rgb), 0.95), 0 -20px 72px rgba(168, 85, 247, 0.82), 0 -32px 104px rgba(236, 72, 153, 0.55), inset 0 1px 18px rgba(var(--primary-rgb), 0.85)'
              : (activeGlow
                ? `0 -4px 30px ${activeGlow.glow}, 0 0 16px ${activeGlow.color}`
                : (dockBackground === 'none' ? 'none' : (collapsed
                  ? '0 -2px 10px rgba(0, 0, 0, 0.4)'
                  : '0 -6px 24px rgba(0, 0, 0, 0.6)'))),
            borderRadius: `${springStateRef.current.r}px`,
            transform: `translate3d(0, ${springStateRef.current.ty}px, 0) scale3d(${((springStateRef.current.w / expWidth) * springStateRef.current.sx).toFixed(4)}, ${((springStateRef.current.h / expHeight) * springStateRef.current.sy).toFixed(4)}, 1)`,
          }}
        >
          {activeGlow && (
            <div 
              className="absolute top-0 left-0 right-0 h-[2px] animate-pulse z-10" 
              style={{ 
                backgroundColor: activeGlow.color, 
                boxShadow: `0 0 16px ${activeGlow.color}` 
              }} 
            />
          )}
        </div>
        {/* Collapsed State */}
        <div
          ref={collapsedLayerRef}
          className={`absolute bottom-0 left-0 right-0 h-[32px] flex items-center justify-center island-content-layer ${
            collapsed ? 'opacity-100 scale-100 pointer-events-auto' : 'opacity-0 scale-95 pointer-events-none'
          }`}
        >
          <div 
            onClick={handleDockClick}
            className="h-[32px] px-3 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
            style={{ width: colWidth }}
          >
            {tabsToRender.map((tab) => (
              <span
                key={tab.id}
                className="relative material-symbols-outlined transition-[color,font-size] duration-200"
                style={{
                  fontSize: activePage === tab.id ? 16 : 13,
                  fontVariationSettings: (activePage === tab.id && tab.filled) ? "'FILL' 1" : "'FILL' 0",
                  color: activePage === tab.id
                    ? 'rgba(var(--primary-rgb), 0.9)'
                    : 'rgba(255, 255, 255, 0.3)',
                  textShadow: activePage === tab.id ? '0 0 8px rgba(var(--primary-rgb), 0.5)' : 'none'
                }}
              >
                {tab.icon}
                {updateDotTab === tab.id && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-primary-fixed-dim" />}
              </span>
            ))}
            <div className="w-px h-3 bg-white/10 mx-0.5" />
            <span className="material-symbols-outlined text-white/25 animate-pulse" style={{ fontSize: 13 }}>expand_less</span>
          </div>
        </div>

        {/* Expanded State */}
        <div
          ref={expandedLayerRef}
          className={`absolute inset-0 flex items-center justify-center island-content-layer ${
            collapsed ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100 pointer-events-auto'
          }`}
        >
          <div className="w-[min(360px,calc(100vw-24px))] h-[68px] px-3 flex justify-around items-center">
            {tabsToRender.map((tab) => {
              const isActive = activePage === tab.id

              if (tab.center) {
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-label={tab.label}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleNavClick(tab.id)}
                    className={`flex items-center justify-center p-3.5 rounded-full transition-all duration-300 scale-100 active:scale-90 relative focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/80 ${
                      isActive
                        ? 'bg-primary-fixed-dim/30 text-primary-fixed-dim shadow-[0_0_24px_rgba(var(--primary-rgb),0.6)] border border-primary-fixed-dim/40'
                        : 'bg-surface-container-high/40 text-on-surface-variant/70 border border-outline-variant/30 hover:text-primary-fixed hover:border-primary-fixed-dim/30 hover:shadow-[0_0_12px_rgba(var(--primary-rgb),0.3)]'
                    }`}
                  >
                    {isActive && (
                      <div className="absolute inset-0 rounded-full animate-ping opacity-20 bg-primary-fixed-dim" />
                    )}
                    <span
                      className="material-symbols-outlined text-[26px]"
                      style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                    >
                      {tab.icon}
                    </span>
                  </button>
                )
              }

              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-label={updateDotTab === tab.id ? `${tab.label}, update available` : tab.label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(tab.id)}
                  className={`flex flex-col items-center justify-center py-1 w-14 rounded-lg transition-all duration-200 active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/80 ${
                    isActive
                      ? 'text-primary-fixed-dim scale-110'
                      : 'text-on-surface-variant/65 hover:text-primary-fixed/90'
                  }`}
                >
                  <span
                    className="relative material-symbols-outlined text-2xl"
                    style={{ 
                      fontVariationSettings: (isActive && tab.filled) ? "'FILL' 1" : "'FILL' 0",
                      textShadow: isActive ? '0 0 10px rgba(var(--primary-rgb), 0.45)' : 'none'
                    }}
                  >
                    {tab.icon}
                    {updateDotTab === tab.id && <span data-update-dot className="absolute top-0 -right-1 w-2 h-2 rounded-full bg-primary-fixed-dim" />}
                  </span>
                  <span style={{ fontSize: 'min(calc(11px * var(--text-scale, 1)), 3vw)' }} className={`font-label-caps mt-1 tracking-wider transition-colors ${isActive ? 'text-primary-fixed-dim font-bold' : 'text-on-surface-variant/65'}`}>
                    {showAppLabels ? tab.label : <div className="h-1.5 w-1.5 rounded-full bg-current opacity-30 mt-1" />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default memo(BottomNavBar)
