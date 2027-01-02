import { useRef, useCallback, useEffect } from 'react'
import { expandNotificationPanel, performAccessibilityAction, openSystemSettings, logNotification } from '../components/LauncherPlugin'
import HapticFeedback from '../utils/HapticFeedback'
import { useAppStore } from '../stores/appStore'
import { drawerTravel, positionDrawerSheet, setDrawerDragging, settleDrawerSheet, stopDrawerMotion } from '../utils/drawerSheet'
import { beginSearchDrag, endSearchDrag, moveSearchDrag } from '../utils/searchSheet'
import { dragAlong, dragOpens, GESTURE_ORIGINS } from '../utils/motionMath'
import { motionOn, setGestureOrigin } from '../utils/motionOrigin'
import { useThemeStore } from '../stores/themeStore'
import { classifyHomeGesture } from '../utils/gestureClassifier'
import { loadGestureMap } from '../utils/gestureMap'
import { nativeDrawerSession } from '../utils/nativeDrawer'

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
  const dragRef = useRef(null)
  const lastSampleRef = useRef(null)
  const releaseVelocityRef = useRef({ x: 0, y: 0 })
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

  const releaseDrag = useCallback((open, velocity = 0, onRest) => {
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null }
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    if (drag.action === 'open_search') {
      endSearchDrag(velocity)
      if (!open) setShowArcSearch(false)
      return
    }
    setDrawerDragging(false)
    if (!drawerSheetRef?.current) return
    settleDrawerSheet(drawerSheetRef.current, mainRef?.current, { open, from: drag.left, velocity: -velocity * (open ? 1000 : 600), vh: drag.size, origin: drag.origin, onRest })
  }, [drawerSheetRef, mainRef, setShowArcSearch])

  const startDrag = useCallback((dx, dy) => {
    const sideways = Math.abs(dx) > Math.abs(dy)
    if (Math.max(Math.abs(dx), Math.abs(dy)) < (sideways ? 14 : 8)) return
    const name = sideways ? (dx > 0 ? 'swipe_right' : 'swipe_left') : (dy > 0 ? 'swipe_down' : 'swipe_up')
    const action = getGestureAction(name)?.action
    if (action !== 'open_drawer' && action !== 'open_search') return
    if (action === 'open_drawer' && nativeDrawerSession().on) return
    const matching = motionOn()
    if (!matching && !(name === 'swipe_up' && action === 'open_drawer')) return
    const { homePages } = useThemeStore.getState()
    if (sideways && (Array.isArray(homePages) ? homePages.length : Number(homePages)) > 1) return
    const origin = GESTURE_ORIGINS[name]
    const size = drawerTravel(origin)
    dragRef.current = { action, name, origin, size, left: size }
    if (action === 'open_search') {
      setGestureOrigin(name)
      beginSearchDrag(origin)
      setShowArcSearch(true)
    } else {
      stopDrawerMotion()
      setDrawerDragging(true)
    }
  }, [setShowArcSearch])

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
    if (e.touches.length === 1) touchPageRef.current = drawerSheetRef?.current?.dataset.drawerOpen === 'true' ? 'drawer' : activePage

    touchCountRef.current = e.touches.length
    if (e.touches.length === 1) {
      maxTouchCountRef.current = 1
      touchStartX.current = e.touches[0].clientX
      touchStartY.current = e.touches[0].clientY
      touchStartTime.current = Date.now()
      lastSampleRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: performance.now() }
      releaseVelocityRef.current = { x: 0, y: 0 }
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
                setGestureOrigin('long_press_empty')
                if (gesture) executeAction(gesture.action, gesture.packageId || gesture.actionData || gesture.app)
                tapCountRef = 0
              }
            }, 600)
          } else if (tapCountRef === 2) {
            if (longPressTimerRef) { clearTimeout(longPressTimerRef); longPressTimerRef = null }
            if (doubleTapTimerRef) { clearTimeout(doubleTapTimerRef); doubleTapTimerRef = null }
            const gesture = getGestureAction('double_tap')
            if (gesture) {
              setGestureOrigin('double_tap')
              executeAction(gesture.action, gesture.packageId || gesture.actionData || gesture.app)
            }
            tapCountRef = 0
          }
        }
      }
    }
  }, [activePage, drawerSheetRef, executeAction])

  const handleTouchMove = useCallback((e) => {
    if (isOverlayActive() && !dragRef.current) return

    touchCountRef.current = e.touches.length
    if (e.touches.length > maxTouchCountRef.current) {
      maxTouchCountRef.current = e.touches.length
    }
    if (maxTouchCountRef.current >= 2) releaseDrag(false)
    touchEndX.current = e.touches[0].clientX
    touchEndY.current = e.touches[0].clientY
    const now = performance.now()
    const last = lastSampleRef.current
    if (last && now - last.at >= 8) {
      const v = releaseVelocityRef.current
      v.x = v.x * 0.35 + ((touchEndX.current - last.x) / (now - last.at)) * 0.65
      v.y = v.y * 0.35 + ((touchEndY.current - last.y) / (now - last.at)) * 0.65
      lastSampleRef.current = { x: touchEndX.current, y: touchEndY.current, at: now }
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

      const vh = window.innerHeight || 800
      const isFromBottomSystemNav = touchStartY.current > vh - 64
      if (activePage === 'home' && touchPageRef.current === 'home' && maxTouchCountRef.current === 1 && drawerSheetRef?.current && !isFromBottomSystemNav) {
        const moveX = touchEndX.current - touchStartX.current
        const moveY = touchEndY.current - touchStartY.current
        if (!dragRef.current) startDrag(moveX, moveY)
        const drag = dragRef.current
        if (drag) {
          const along = Math.max(0, dragAlong(drag.origin, moveX, moveY))
          drag.left = Math.max(0, drag.size - along)
          if (drag.action === 'open_search') {
            moveSearchDrag(along)
          } else if (!rafRef.current) {
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null
              if (dragRef.current !== drag || !drawerSheetRef.current) return
              positionDrawerSheet(drawerSheetRef.current, mainRef?.current, drag.left, drag.size, drag.origin)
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
  }, [activePage, drawerSheetRef, mainRef, releaseDrag, startDrag])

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

  const showDrawerPage = useCallback(() => {
    requestAnimationFrame(() => setTimeout(() => {
      if (useAppStore.getState().activePage === 'home' && drawerSheetRef.current?.dataset.drawerOpen === 'true') setActivePage('drawer')
    }))
  }, [drawerSheetRef, setActivePage])

  const handleTouchEnd = useCallback((e) => {
    if (e?.touches && e.touches.length > 0) return
    if (longPressTimerRef) { clearTimeout(longPressTimerRef); longPressTimerRef = null }
    if (isOverlayActive() && dragRef.current?.action !== 'open_search') {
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

    // Interactive release on Home: snap open or closed with spring physics
    if (dragRef.current) {
      const { origin } = dragRef.current
      const along = dragAlong(origin, deltaX, deltaY)
      const sampled = dragAlong(origin, releaseVelocityRef.current.x, releaseVelocityRef.current.y)
      const velocity = sampled < 0 ? sampled : Math.max(along / Math.max(1, duration), sampled)
      const opening = activePage === 'home' && dragOpens(along, velocity)
      releaseDrag(opening, velocity, opening ? showDrawerPage : undefined)
      if (opening) HapticFeedback.light()
      touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
      initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
      return
    }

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
          setGestureOrigin('swipe_right')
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
        setGestureOrigin(gestureName)
        executeAction(gesture.action, gesture.actionData || gesture.packageId || gesture.app)
        touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
        initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
        return
      }
    }

    touchStartX.current = null; touchEndX.current = null; touchStartY.current = null; touchEndY.current = null
    initialPinchDistRef.current = 0; currentPinchDistRef.current = 0
  }, [activePage, setActivePage, detectGesture, executeAction, releaseDrag, showDrawerPage])

  return { handleTouchStart, handleTouchMove, handleTouchEnd, handleTouchCancel }
}
