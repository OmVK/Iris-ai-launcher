import { useRef, useCallback, useEffect } from 'react'
import { expandNotificationPanel, performAccessibilityAction, openSystemSettings, logNotification } from '../components/LauncherPlugin'
import HapticFeedback from '../utils/HapticFeedback'
import { useAppStore } from '../stores/appStore'
import { animateSpring, SPRING_PRESETS } from '../utils/springPhysics'
import { classifyHomeGesture } from '../utils/gestureClassifier'

let contextMenuOpen = false
let doubleTapTimerRef = null
let tapCountRef = 0
let longPressTimerRef = null

export function setContextMenuOpen(v) {
  contextMenuOpen = v
}

function isOverlayActive() {
  try {
    const s = useAppStore.getState()
    return !!(s.showArcSearch || s.showChronoLock || s.showVaultExplorer || contextMenuOpen)
  } catch {
    return contextMenuOpen
  }
}

const DEFAULT_GESTURE_MAP = {
  swipe_up: { action: 'open_drawer' },
  swipe_down: { action: 'notifications' },
  double_tap: { action: 'open_search' },
  swipe_left: { action: 'do_nothing' },
  swipe_right: { action: 'do_nothing' },
  long_press_empty: { action: 'do_nothing' },
  pinch_in: { action: 'do_nothing' },
  two_finger_swipe_up: { action: 'do_nothing' },
  two_finger_swipe_down: { action: 'do_nothing' },
}

function getGestureMap() {
  try {
    const raw = localStorage.getItem('iris_gesture_map')
    if (raw) return { ...DEFAULT_GESTURE_MAP, ...JSON.parse(raw) }
  } catch {}
  return DEFAULT_GESTURE_MAP
}

function getGestureAction(gestureId) {
  const map = getGestureMap()
  const entry = map[gestureId]
  if (!entry || entry.action === 'do_nothing') return null
  return entry
}

export default function useAppGestures({ activePage, setActivePage, setShowArcSearch, launchApp, drawerSheetRef, mainRef }) {
  const touchStartX = useRef(null)
  const touchStartY = useRef(null)
  const touchEndX = useRef(null)
  const touchEndY = useRef(null)
  const touchStartTime = useRef(null)
  const touchCountRef = useRef(1)
  const maxTouchCountRef = useRef(1)
  const initialPinchDistRef = useRef(0)
  const currentPinchDistRef = useRef(0)
  const rafRef = useRef(null)
  const swipeUpActiveRef = useRef(false)
  const lastSampleYRef = useRef(null)
  const lastSampleTimeRef = useRef(0)
  const releaseVelocityYRef = useRef(0)
  const cancelDrawerSpringRef = useRef(null)

  useEffect(() => {
    return () => {
      if (cancelDrawerSpringRef.current) {
        cancelDrawerSpringRef.current()
        cancelDrawerSpringRef.current = null
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      if (doubleTapTimerRef) {
        clearTimeout(doubleTapTimerRef)
        doubleTapTimerRef = null
      }
      if (longPressTimerRef) {
        clearTimeout(longPressTimerRef)
        longPressTimerRef = null
      }
      tapCountRef = 0
    }
  }, [])

  const executeAction = useCallback((actionType, actionData) => {
    if (!actionType || actionType === 'do_nothing') return
    HapticFeedback.light()
    switch (actionType) {
      case 'open_home': setActivePage('home'); break
      case 'open_drawer': setActivePage('drawer'); break
      case 'open_settings': setActivePage('settings'); break
      case 'assistant': window.dispatchEvent(new CustomEvent('iris-activate-assistant')); break
      case 'open_widgets': setActivePage('widgets'); break
      case 'open_folder': break
      case 'notifications': expandNotificationPanel(); break
      case 'open_search': setShowArcSearch(true); break
      case 'recents':
        performAccessibilityAction('recents').then((res) => {
          if (res?.needsPermission) {
            logNotification('ACCESSIBILITY', 'Enable IRIS Accessibility Service for Recents gesture', 'warning')
            openSystemSettings('accessibility')
          }
        })
        break
      case 'launch_app': if (actionData && launchApp) launchApp(actionData); break
      case 'quick_settings':
        performAccessibilityAction('quick_settings').then((res) => {
          if (!res?.success) setActivePage('settings')
        })
        break
      case 'screen_lock':
        performAccessibilityAction('lock_screen').then((res) => {
          if (res?.needsPermission) {
            logNotification('ACCESSIBILITY', 'Enable IRIS Accessibility Service for Instant Screen Lock', 'warning')
            openSystemSettings('accessibility')
          }
        })
        break
      case 'screenshot':
        performAccessibilityAction('screenshot').then((res) => {
          if (res?.needsPermission) {
            logNotification('ACCESSIBILITY', 'Enable IRIS Accessibility Service for Screenshot gesture', 'warning')
            openSystemSettings('accessibility')
          }
        })
        break
      case 'split_screen':
        performAccessibilityAction('split_screen')
        break
      case 'last_app':
        performAccessibilityAction('recents')
        break
      default: break
    }
  }, [setActivePage, setShowArcSearch, launchApp])

  const detectGesture = useCallback((deltaX, deltaY, _startX, startY, duration, maxTouchCount, pinchRatio) => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800
    return classifyHomeGesture({
      deltaX,
      deltaY,
      startY,
      viewportHeight: vh,
      duration,
      maxTouchCount,
      pinchRatio
    })
  }, [])

  const handleTouchStart = useCallback((e) => {
    if (isOverlayActive()) return

    touchCountRef.current = e.touches.length
    if (e.touches.length === 1) {
      maxTouchCountRef.current = 1
      touchStartX.current = e.touches[0].clientX
      touchStartY.current = e.touches[0].clientY
      touchStartTime.current = Date.now()
      lastSampleYRef.current = e.touches[0].clientY
      lastSampleTimeRef.current = performance.now()
      releaseVelocityYRef.current = 0
      initialPinchDistRef.current = 0
      currentPinchDistRef.current = 0
    } else {
      maxTouchCountRef.current = Math.max(maxTouchCountRef.current, e.touches.length)
      if (longPressTimerRef) { clearTimeout(longPressTimerRef); longPressTimerRef = null }
      if (doubleTapTimerRef) { clearTimeout(doubleTapTimerRef); doubleTapTimerRef = null }
      tapCountRef = 0
    }

    if (e.touches.length >= 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const dist = Math.hypot(dx, dy)
      if (initialPinchDistRef.current <= 0) {
        initialPinchDistRef.current = dist
      }
      currentPinchDistRef.current = dist
    }

    // Only run tap / long-press timers on the Home screen to avoid interfering with scrolling in sub-pages
    if (activePage === 'home' && e.touches.length === 1 && maxTouchCountRef.current === 1) {
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800
      // Ignore taps / holds in the bottom 64px system navigation gesture area
      if (e.touches[0].clientY <= vh - 64) {
        if (!e.target.closest('button') && !e.target.closest('input') && !e.target.closest('.app-icon-item') && !e.target.closest('[data-no-arc]')) {
          tapCountRef++
          if (tapCountRef === 1) {
            doubleTapTimerRef = setTimeout(() => { tapCountRef = 0 }, 350)
            longPressTimerRef = setTimeout(() => {
              if (tapCountRef === 1) {
                const gesture = getGestureAction('long_press_empty')
                if (gesture) executeAction(gesture.action, gesture.packageId || gesture.actionData || gesture.app)
                tapCountRef = 0
              }
            }, 600)
          } else if (tapCountRef === 2) {
            if (longPressTimerRef) { clearTimeout(longPressTimerRef); longPressTimerRef = null }
            if (doubleTapTimerRef) { clearTimeout(doubleTapTimerRef); doubleTapTimerRef = null }
            const gesture = getGestureAction('double_tap')
            if (gesture) {
              executeAction(gesture.action, gesture.packageId || gesture.actionData || gesture.app)
            }
            tapCountRef = 0
          }
        }
      }
    }
  }, [activePage, executeAction])

  const handleTouchMove = useCallback((e) => {
    if (isOverlayActive()) return

    touchCountRef.current = e.touches.length
    if (e.touches.length > maxTouchCountRef.current) {
      maxTouchCountRef.current = e.touches.length
    }
    if (maxTouchCountRef.current >= 2 && swipeUpActiveRef.current) {
      swipeUpActiveRef.current = false
      if (drawerSheetRef?.current && activePage === 'home') {
        drawerSheetRef.current.style.transition = 'none'
        drawerSheetRef.current.style.transform = 'translate3d(0, 100%, 0)'
      }
      if (mainRef?.current && activePage === 'home') {
        mainRef.current.style.transform = ''
        mainRef.current.style.opacity = '1'
      }
    }
    touchEndX.current = e.touches[0].clientX
    touchEndY.current = e.touches[0].clientY
    const nowPerf = performance.now()
    const dtSample = nowPerf - lastSampleTimeRef.current
    if (dtSample >= 8 && lastSampleYRef.current !== null) {
      const instVel = Math.abs(touchEndY.current - lastSampleYRef.current) / dtSample
      releaseVelocityYRef.current = releaseVelocityYRef.current * 0.35 + instVel * 0.65
      lastSampleYRef.current = touchEndY.current
      lastSampleTimeRef.current = nowPerf
    }

    if (touchStartX.current !== null && touchStartY.current !== null) {
      const dx = Math.abs(touchEndX.current - touchStartX.current)
      const dy = Math.abs(touchEndY.current - touchStartY.current)
      if (dx > 15 || dy > 15) {
        if (longPressTimerRef) {
          clearTimeout(longPressTimerRef)
          longPressTimerRef = null
        }
      }

      // Interactive 1:1 finger tracking when swiping up on Home (only if swipe_up is assigned to open_drawer)
      // Exclude touches originating from the bottom 64px system navigation zone (Recent Apps swipe)
      const vh = window.innerHeight || 800
      const isFromBottomSystemNav = touchStartY.current !== null && touchStartY.current > vh - 64
      if (activePage === 'home' && maxTouchCountRef.current === 1 && drawerSheetRef?.current && !isFromBottomSystemNav) {
        if (!swipeUpActiveRef.current) {
          const swipeUpGesture = getGestureAction('swipe_up')
          swipeUpActiveRef.current = swipeUpGesture?.action === 'open_drawer'
        }
        if (swipeUpActiveRef.current) {
          const deltaY = touchEndY.current - touchStartY.current
          if (deltaY < -8 && dx < Math.abs(deltaY) * 1.5) {
            if (rafRef.current) cancelAnimationFrame(rafRef.current)
            rafRef.current = requestAnimationFrame(() => {
              const sheetEl = drawerSheetRef.current
              if (!sheetEl) return
              const currentTranslate = Math.max(0, vh + deltaY)
              const progress = Math.max(0, Math.min(1, 1 - currentTranslate / vh))
              const sx = 0.9 + progress * 0.1
              const sy = 0.92 + progress * 0.08
              if (typeof window !== 'undefined') window.__irisCancelDrawerClose?.()
              sheetEl.style.transition = 'none'
              sheetEl.style.transformOrigin = 'bottom center'
              sheetEl.style.transform = `translate3d(0, ${currentTranslate}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`
              if (mainRef?.current) {
                const bgScale = 1 - progress * 0.06
                const bgOpacity = Math.max(0.2, 1 - progress * 0.85)
                mainRef.current.style.transition = 'none'
                mainRef.current.style.transform = `scale3d(${bgScale.toFixed(4)}, ${bgScale.toFixed(4)}, 1)`
                mainRef.current.style.opacity = bgOpacity.toFixed(3)
              }
            })
          }
        }
      }
    }

    if (e.touches.length >= 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const dist = Math.hypot(dx, dy)
      if (initialPinchDistRef.current <= 0) {
        initialPinchDistRef.current = dist
      }
      currentPinchDistRef.current = dist
    }
  }, [activePage, drawerSheetRef, mainRef])

  const handleTouchEnd = useCallback((e) => {
    if (e?.touches && e.touches.length > 0) return
    if (longPressTimerRef) { clearTimeout(longPressTimerRef); longPressTimerRef = null }
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null }
    swipeUpActiveRef.current = false

    if (isOverlayActive()) {
      touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
      return
    }

    if (touchStartX.current === null || touchEndX.current === null) return
    const deltaX = touchEndX.current - touchStartX.current
    const deltaY = touchEndY.current - touchStartY.current
    const startX = touchStartX.current
    const duration = Date.now() - (touchStartTime.current || 0)
    const absDeltaY = Math.abs(deltaY)
    const absDeltaX = Math.abs(deltaX)

    // Interactive release on Home: snap open or closed with spring physics (only if 1-finger swipe_up is assigned to open_drawer)
    if (activePage === 'home' && maxTouchCountRef.current === 1 && drawerSheetRef?.current && touchStartY.current !== null && touchEndY.current !== null) {
      const vh = window.innerHeight || 800
      const isFromBottomSystemNav = touchStartY.current > vh - 64

      if (isFromBottomSystemNav) {
        // If gesture originated in the bottom system navigation zone, ensure drawer stays closed
        drawerSheetRef.current.style.transition = 'none'
        drawerSheetRef.current.style.transformOrigin = ''
        drawerSheetRef.current.style.transform = 'translate3d(0, 100%, 0)'
        drawerSheetRef.current.style.pointerEvents = 'none'
        if (mainRef?.current) {
          mainRef.current.dataset.fadedOnSwipe = 'false'
          mainRef.current.style.transition = 'opacity 120ms ease-out'
          mainRef.current.style.transform = ''
          mainRef.current.style.opacity = '1'
          mainRef.current.style.pointerEvents = 'auto'
        }
      } else {
        const swipeUpGesture = getGestureAction('swipe_up')
        if (swipeUpGesture?.action === 'open_drawer') {
          if (deltaY < -8 && absDeltaX < Math.abs(deltaY) * 1.5) {
            const avgVelocity = Math.abs(deltaY) / Math.max(1, duration)
            const velocity = Math.max(avgVelocity, releaseVelocityYRef.current)
            const currentTranslate = Math.max(0, vh + deltaY)
            const opening = deltaY < -38 || (velocity > 0.2 && deltaY < -14)
            if (cancelDrawerSpringRef.current) {
              cancelDrawerSpringRef.current()
              cancelDrawerSpringRef.current = null
            }
            const sheetEl = drawerSheetRef.current
            const mainEl = mainRef?.current
            if (opening) {
              HapticFeedback.light()
              if (typeof window !== 'undefined') window.__irisCancelDrawerClose?.()
              sheetEl.dataset.drawerOpen = 'true'
              sheetEl.style.transition = 'none'
              sheetEl.style.transformOrigin = 'bottom center'
              sheetEl.style.pointerEvents = 'auto'
              if (mainEl) mainEl.style.pointerEvents = 'none'
              cancelDrawerSpringRef.current = animateSpring({
                from: currentTranslate,
                to: 0,
                velocity: -velocity * 1000,
                ...SPRING_PRESETS.genie,
                onUpdate: (y) => {
                  const clamped = Math.max(0, y)
                  const p = Math.max(0, Math.min(1, 1 - clamped / vh))
                  const sx = 0.9 + p * 0.1
                  const sy = 0.92 + p * 0.08
                  sheetEl.style.transform = `translate3d(0, ${clamped.toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`
                  if (mainEl) {
                    const s = 1 - p * 0.06
                    mainEl.style.transform = `scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`
                    mainEl.style.opacity = Math.max(0, 1 - p).toFixed(3)
                  }
                },
                onComplete: () => {
                  sheetEl.style.transform = 'translate3d(0, 0, 0)'
                  sheetEl.style.transformOrigin = ''
                  if (mainEl) {
                    mainEl.style.transform = ''
                    mainEl.style.opacity = '0'
                  }
                  cancelDrawerSpringRef.current = null
                  setActivePage('drawer')
                },
              })
            } else {
              sheetEl.dataset.drawerOpen = 'false'
              sheetEl.style.transition = 'none'
              sheetEl.style.pointerEvents = 'none'
              if (mainEl) mainEl.style.pointerEvents = 'auto'
              cancelDrawerSpringRef.current = animateSpring({
                from: currentTranslate,
                to: vh,
                velocity: velocity * 600,
                ...SPRING_PRESETS.sheet,
                onUpdate: (y) => {
                  const clamped = Math.max(0, Math.min(vh, y))
                  sheetEl.style.transform = `translate3d(0, ${clamped.toFixed(2)}px, 0)`
                  if (mainEl) {
                    const p = Math.max(0, Math.min(1, 1 - clamped / vh))
                    const s = 1 - p * 0.06
                    mainEl.style.transform = `scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`
                    mainEl.style.opacity = Math.max(0.2, 1 - p * 0.85).toFixed(3)
                  }
                },
                onComplete: () => {
                  sheetEl.style.transform = 'translate3d(0, 100%, 0)'
                  if (mainEl) {
                    mainEl.style.transform = ''
                    mainEl.style.opacity = '1'
                  }
                  cancelDrawerSpringRef.current = null
                },
              })
            }
            touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
            initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
            return
          }
        }
      }
    }

    // Sub-Pages & Drawer handling: Home gestures must not run outside 'home'
    if (activePage !== 'home') {
      if (activePage !== 'drawer') {
        const edgeThreshold = Math.min(100, (typeof window !== 'undefined' ? window.innerWidth : 400) * 0.3)
        if (deltaX > 70 && absDeltaY < 65 && startX < edgeThreshold) {
          HapticFeedback.light()
          setActivePage('home')
        }
      }
      touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
      initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
      return
    }

    // Home Screen Gestures
    const pinchRatio = initialPinchDistRef.current > 0 ? currentPinchDistRef.current / initialPinchDistRef.current : 0
    const peakTouches = maxTouchCountRef.current
    maxTouchCountRef.current = 1
    const gestureName = detectGesture(deltaX, deltaY, startX, touchStartY.current, duration, peakTouches, pinchRatio)
    
    if (gestureName) {
      const gesture = getGestureAction(gestureName)
      if (gesture) {
        executeAction(gesture.action, gesture.actionData || gesture.packageId || gesture.app)
        touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
        initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
        return
      }
    }

    touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
    initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
  }, [activePage, setActivePage, detectGesture, executeAction, drawerSheetRef, mainRef])

  return { handleTouchStart, handleTouchMove, handleTouchEnd }
}
