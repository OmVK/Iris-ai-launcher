import { useRef, useCallback, useEffect } from 'react'
import { expandNotificationPanel, performAccessibilityAction, openSystemSettings, logNotification } from '../components/LauncherPlugin'
import HapticFeedback from '../utils/HapticFeedback'
import { useAppStore } from '../stores/appStore'
import { positionDrawerSheet, settleDrawerSheet, stopDrawerMotion } from '../utils/drawerSheet'
import { classifyHomeGesture } from '../utils/gestureClassifier'
import { loadGestureMap } from '../utils/gestureMap'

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

function getGestureAction(gestureId) {
  const entry = loadGestureMap()[gestureId]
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
  const draggedToRef = useRef(null)
  const touchPageRef = useRef(null)

  useEffect(() => {
    return () => {
      stopDrawerMotion()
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

  const releaseDrag = useCallback((open, velocity = 0) => {
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null }
    swipeUpActiveRef.current = false
    const from = draggedToRef.current
    draggedToRef.current = null
    if (from === null || !drawerSheetRef?.current) return
    settleDrawerSheet(drawerSheetRef.current, mainRef?.current, { open, from, velocity, vh: window.innerHeight || 800 })
  }, [drawerSheetRef, mainRef])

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
          if (res?.needsPermission) {
            logNotification('ACCESSIBILITY', 'Enable IRIS Accessibility Service for Quick Settings gesture', 'warning')
            openSystemSettings('accessibility')
          }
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
    if (e.touches.length === 1) touchPageRef.current = null
    if (isOverlayActive()) return
    if (e.touches.length === 1) touchPageRef.current = activePage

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
    if (maxTouchCountRef.current >= 2) releaseDrag(false)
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
        tapCountRef = 0
      }

      // Interactive 1:1 finger tracking when swiping up on Home (only if swipe_up is assigned to open_drawer)
      // Exclude touches originating from the bottom 64px system navigation zone (Recent Apps swipe)
      const vh = window.innerHeight || 800
      const isFromBottomSystemNav = touchStartY.current !== null && touchStartY.current > vh - 64
      if (activePage === 'home' && touchPageRef.current === 'home' && maxTouchCountRef.current === 1 && drawerSheetRef?.current && !isFromBottomSystemNav) {
        if (!swipeUpActiveRef.current) {
          const swipeUpGesture = getGestureAction('swipe_up')
          swipeUpActiveRef.current = swipeUpGesture?.action === 'open_drawer'
        }
        if (swipeUpActiveRef.current) {
          const deltaY = touchEndY.current - touchStartY.current
          if (deltaY < -8 && dx < Math.abs(deltaY) * 1.5) {
            if (draggedToRef.current === null) stopDrawerMotion()
            draggedToRef.current = Math.max(0, vh + deltaY)
          } else if (draggedToRef.current !== null) {
            draggedToRef.current = Math.min(vh, Math.max(0, vh + deltaY))
          }
          if (draggedToRef.current !== null && !rafRef.current) {
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null
              if (draggedToRef.current === null || !drawerSheetRef.current) return
              positionDrawerSheet(drawerSheetRef.current, mainRef?.current, draggedToRef.current, vh)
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
  }, [activePage, drawerSheetRef, mainRef, releaseDrag])

  const handleTouchCancel = useCallback(() => {
    if (longPressTimerRef) { clearTimeout(longPressTimerRef); longPressTimerRef = null }
    tapCountRef = 0
    releaseDrag(false)
    touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
    initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
  }, [releaseDrag])

  useEffect(() => {
    const onHidden = () => { if (document.hidden) handleTouchCancel() }
    document.addEventListener('visibilitychange', onHidden)
    return () => document.removeEventListener('visibilitychange', onHidden)
  }, [handleTouchCancel])

  const handleTouchEnd = useCallback((e) => {
    if (e?.touches && e.touches.length > 0) return
    if (longPressTimerRef) { clearTimeout(longPressTimerRef); longPressTimerRef = null }
    if (isOverlayActive()) {
      releaseDrag(false)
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

    // Interactive release on Home: snap open or closed with spring physics
    if (draggedToRef.current !== null) {
      const velocity = Math.max(absDeltaY / Math.max(1, duration), releaseVelocityYRef.current)
      const upward = deltaY < 0 && absDeltaX < absDeltaY * 1.5
      const opening = activePage === 'home' && upward && (deltaY < -38 || (velocity > 0.2 && deltaY < -14))
      releaseDrag(opening, opening ? -velocity * 1000 : velocity * 600)
      if (opening) {
        HapticFeedback.light()
        setActivePage('drawer')
      }
      touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
      initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
      return
    }
    swipeUpActiveRef.current = false

    if (touchPageRef.current !== activePage) {
      touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
      initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
      return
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
  }, [activePage, setActivePage, detectGesture, executeAction, releaseDrag])

  return { handleTouchStart, handleTouchMove, handleTouchEnd, handleTouchCancel }
}
