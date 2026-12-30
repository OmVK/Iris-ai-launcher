import { useEffect, useRef } from 'react'
import HapticFeedback from '../utils/HapticFeedback'
import { homeScale, viewRect } from '../utils/homeMeasure'

const START_DISTANCE = 10
const EDGE_WIDTH = 26
const EDGE_WAIT_MS = 650
const TICK_MS = 50
const SCROLL_ZONE = 70

function makeGhost(root, source) {
  const rect = viewRect(root, source)
  const scale = homeScale(root)
  const ghost = source.cloneNode(true)
  ghost.removeAttribute('data-home-key')
  ghost.querySelector('[data-widget-handles]')?.remove()
  Object.assign(ghost.style, {
    zoom: String(scale),
    position: 'fixed',
    left: `${rect.left / scale}px`,
    top: `${rect.top / scale}px`,
    width: `${rect.width / scale}px`,
    height: `${rect.height / scale}px`,
    margin: '0',
    opacity: '0.92',
    zIndex: '9997',
    pointerEvents: 'none',
    transition: 'none',
    willChange: 'transform',
  })
  document.body.appendChild(ghost)
  return { ghost, rect, scale }
}

export default function useHomeDrag(targetRef, handlers, rootRef = targetRef) {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  useEffect(() => {
    const target = targetRef.current
    const root = rootRef.current
    if (!target || !root) return undefined

    let candidate = null
    let drag = null

    const clear = () => {
      if (drag) {
        clearInterval(drag.ticker)
        drag.ghost.remove()
      }
      drag = null
      candidate = null
    }

    const abort = () => {
      if (drag) handlersRef.current.onCancel()
      clear()
    }

    const placeGhost = () => {
      const dx = (drag.x - candidate.x) / drag.scale
      const dy = (drag.y - candidate.y) / drag.scale
      drag.ghost.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.06)`
    }

    const report = () => handlersRef.current.onMove({
      key: candidate.key,
      x: drag.x,
      y: drag.y,
      offsetX: drag.x - candidate.x + drag.rect.left,
      offsetY: drag.y - candidate.y + drag.rect.top,
      scale: drag.scale,
    })

    const tick = () => {
      if (!candidate.source.isConnected) {
        abort()
        return
      }
      const width = window.innerWidth
      const side = drag.x < EDGE_WIDTH ? -1 : drag.x > width - EDGE_WIDTH ? 1 : 0
      if (side !== drag.side) {
        drag.side = side
        drag.sideSince = performance.now()
      } else if (side && performance.now() - drag.sideSince > EDGE_WAIT_MS) {
        drag.sideSince = performance.now()
        if (handlersRef.current.onTurnPage(side)) HapticFeedback.light()
      }
      const box = viewRect(root, root)
      const before = root.scrollTop
      if (drag.y < box.top + SCROLL_ZONE) root.scrollTop -= 8
      else if (drag.y > box.bottom - SCROLL_ZONE * 2) root.scrollTop += 8
      if (root.scrollTop !== before || side) report()
    }

    const begin = (touch) => {
      const { key, source } = candidate
      drag = { ...makeGhost(root, source), x: touch.clientX, y: touch.clientY, side: 0, sideSince: 0, ticker: setInterval(tick, TICK_MS) }
      HapticFeedback.light()
      handlersRef.current.onStart(key)
      placeGhost()
    }

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) {
        abort()
        return
      }
      clear()
      if (e.target.closest?.('[data-widget-handle]')) return
      const source = e.target.closest?.('[data-home-key]')
      if (!source) return
      const touch = e.touches[0]
      candidate = { key: source.dataset.homeKey, source, x: touch.clientX, y: touch.clientY, held: source.hasAttribute('data-widget-selected') }
    }

    const onContextMenu = (e) => {
      if (!candidate?.source.contains(e.target)) return
      e.preventDefault()
      candidate.held = true
    }

    const onTouchMove = (e) => {
      if (!candidate) return
      const touch = e.touches[0]
      const distance = Math.hypot(touch.clientX - candidate.x, touch.clientY - candidate.y)
      if (!candidate.held) {
        if (distance > START_DISTANCE) candidate = null
        return
      }
      if (e.cancelable) e.preventDefault()
      e.stopPropagation()
      if (!drag) {
        if (distance <= START_DISTANCE) return
        begin(touch)
      }
      drag.x = touch.clientX
      drag.y = touch.clientY
      placeGhost()
      report()
    }

    const onTouchEnd = (e) => {
      if (drag) {
        if (e.cancelable) e.preventDefault()
        HapticFeedback.light()
        handlersRef.current.onDrop(candidate.key)
      }
      clear()
    }

    const onDragStart = (e) => e.preventDefault()
    const onHidden = () => { if (document.hidden) abort() }

    target.addEventListener('touchstart', onTouchStart, { capture: true, passive: true })
    target.addEventListener('touchmove', onTouchMove, { capture: true, passive: false })
    target.addEventListener('touchend', onTouchEnd, { capture: true, passive: false })
    target.addEventListener('touchcancel', abort, { capture: true, passive: true })
    target.addEventListener('contextmenu', onContextMenu, { capture: true })
    target.addEventListener('dragstart', onDragStart)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      abort()
      target.removeEventListener('touchstart', onTouchStart, { capture: true })
      target.removeEventListener('touchmove', onTouchMove, { capture: true })
      target.removeEventListener('touchend', onTouchEnd, { capture: true })
      target.removeEventListener('touchcancel', abort, { capture: true })
      target.removeEventListener('contextmenu', onContextMenu, { capture: true })
      target.removeEventListener('dragstart', onDragStart)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [targetRef, rootRef])
}
