import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { animateSpring, rubberBandDamp, SPRING_PRESETS } from '../utils/springPhysics'
import { pullProgress, pullTarget } from '../utils/pullDown'
import PowerSaveManager from '../utils/PowerSaveManager'
import HapticFeedback from '../utils/HapticFeedback'

const MAX_STRETCH = 22

export default function usePullDown({ open, onOpenChange }) {
  const rootRef = useRef(null)
  const clipRef = useRef(null)
  const panelRef = useRef(null)
  const motion = useRef({ progress: open ? 1 : 0, height: 0, stop: null, drag: null, raf: 0, draggedAt: 0, below: [] })
  const openRef = useRef(open)
  openRef.current = open

  const place = useCallback((progress) => {
    const m = motion.current
    m.progress = progress
    if (!panelRef.current) return
    const extra = Math.max(0, progress - 1) * m.height
    const y = progress > 1 ? Math.min(MAX_STRETCH, extra) : (progress - 1) * m.height
    const transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
    panelRef.current.style.transform = transform
    m.below.forEach((el) => { el.style.transform = transform })
  }, [])

  const rest = useCallback((isOpen) => {
    const m = motion.current
    const clip = clipRef.current
    if (!clip || !panelRef.current) return
    m.progress = isOpen ? 1 : 0
    clip.style.height = isOpen ? 'auto' : '0px'
    clip.style.visibility = isOpen ? 'visible' : 'hidden'
    panelRef.current.style.transform = ''
    panelRef.current.style.willChange = ''
    m.below.forEach((el) => { el.style.transform = '' })
    m.below = []
    rootRef.current.dataset.pulled = String(isOpen)
  }, [])

  const prepare = useCallback(() => {
    const m = motion.current
    if (m.stop) { m.stop(); m.stop = null }
    const clip = clipRef.current
    clip.style.height = 'auto'
    clip.style.visibility = 'visible'
    panelRef.current.style.willChange = 'transform'
    rootRef.current.dataset.pulled = 'true'
    m.height = clip.offsetHeight || 1
    m.below = []
    for (let el = rootRef.current.nextElementSibling; el; el = el.nextElementSibling) m.below.push(el)
    place(m.progress)
  }, [place])

  const settle = useCallback((next, velocity = 0) => {
    const m = motion.current
    if (!clipRef.current) return
    prepare()
    if (next !== openRef.current) onOpenChange(next)
    if (PowerSaveManager.shouldDisable('pageTransitions')) return rest(next)
    m.stop = animateSpring({
      from: m.progress,
      to: next ? 1 : 0,
      velocity: velocity / m.height,
      ...(next ? SPRING_PRESETS.liquid : SPRING_PRESETS.sheet),
      precision: 0.3 / m.height,
      velocityPrecision: 6 / m.height,
      onUpdate: (p) => place(next ? p : Math.max(0, p)),
      onComplete: () => { m.stop = null; rest(next) },
    })
  }, [onOpenChange, place, prepare, rest])

  useLayoutEffect(() => { rest(openRef.current) }, [rest])

  useEffect(() => {
    const m = motion.current
    return () => {
      if (m.stop) m.stop()
      cancelAnimationFrame(m.raf)
      m.below.forEach((el) => { el.style.transform = '' })
    }
  }, [])

  const onTouchStart = (e) => {
    if (e.touches.length !== 1 || e.target.closest('input')) return
    const { clientX: x, clientY: y } = e.touches[0]
    motion.current.drag = { x, y, lastY: y, lastAt: performance.now(), velocity: 0, active: false, from: 0 }
  }

  const onTouchMove = (e) => {
    const m = motion.current
    const drag = m.drag
    if (!drag || !clipRef.current) return
    const { clientX: x, clientY: y } = e.touches[0]
    if (!drag.active) {
      const dy = Math.abs(y - drag.y)
      if (dy < 8 || dy < Math.abs(x - drag.x)) return
      drag.active = true
      drag.y = y
      prepare()
      drag.from = m.progress
    }
    const now = performance.now()
    if (now - drag.lastAt >= 8) {
      drag.velocity = drag.velocity * 0.35 + ((y - drag.lastY) / (now - drag.lastAt)) * 650
      drag.lastY = y
      drag.lastAt = now
    }
    drag.progress = pullProgress(drag.from, y - drag.y, m.height, (over) => rubberBandDamp(over, 60))
    if (!m.raf) {
      m.raf = requestAnimationFrame(() => {
        m.raf = 0
        if (m.drag?.active) place(m.drag.progress)
      })
    }
  }

  const finishDrag = (cancelled) => {
    const m = motion.current
    const drag = m.drag
    m.drag = null
    if (!drag?.active) return
    cancelAnimationFrame(m.raf)
    m.raf = 0
    m.draggedAt = performance.now()
    if (drag.progress !== undefined) place(drag.progress)
    const velocity = performance.now() - drag.lastAt > 90 ? 0 : drag.velocity
    const next = cancelled ? openRef.current : pullTarget(openRef.current, m.progress, velocity)
    if (next !== openRef.current) HapticFeedback.light()
    settle(next, velocity)
  }

  const handlers = {
    onTouchStart,
    onTouchMove,
    onTouchEnd: () => finishDrag(false),
    onTouchCancel: () => finishDrag(true),
    onClickCapture: (e) => {
      if (performance.now() - motion.current.draggedAt < 350) {
        e.stopPropagation()
        e.preventDefault()
      }
    },
  }

  return { rootRef, clipRef, panelRef, handlers, toggle: () => settle(!openRef.current) }
}
