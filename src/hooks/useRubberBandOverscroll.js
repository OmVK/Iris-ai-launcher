import { useEffect } from 'react'
import { animateSpring, rubberBandDamp, SPRING_PRESETS } from '../utils/springPhysics'

export default function useRubberBandOverscroll(containerRef, enabled = true) {
  useEffect(() => {
    const el = containerRef?.current
    if (!el || !enabled) return undefined

    let edgeY = null
    let lastY = 0
    let maxScroll = 0
    let isPulling = false
    let currentOffset = 0
    let cancelSpring = null

    const applyTransform = (offset) => {
      currentOffset = offset
      if (Math.abs(offset) < 0.25) {
        el.style.transform = ''
        el.style.transformOrigin = ''
        el.style.willChange = ''
        return
      }
      const stretch = 1 + Math.min(0.045, Math.abs(offset) / 1400)
      el.style.willChange = 'transform'
      el.style.transformOrigin = offset > 0 ? 'top center' : 'bottom center'
      el.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0) scaleY(${stretch.toFixed(4)})`
    }

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) return
      if (cancelSpring) {
        cancelSpring()
        cancelSpring = null
      }
      edgeY = null
      lastY = e.touches[0].clientY
      isPulling = false
      maxScroll = el.scrollHeight - el.clientHeight
    }

    const onTouchMove = (e) => {
      if (e.touches.length !== 1) return
      const y = e.touches[0].clientY
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop >= maxScroll - 2
      if (!atTop && !atBottom) edgeY = null
      else if (edgeY === null) edgeY = lastY
      lastY = y
      const dy = edgeY === null ? 0 : y - edgeY

      if ((atTop && dy > 0) || (atBottom && dy < 0)) {
        isPulling = true
        const damped = rubberBandDamp(dy, 260, 0.36)
        applyTransform(Math.max(-92, Math.min(92, damped)))
      } else if (isPulling) {
        isPulling = false
        applyTransform(0)
      }
    }

    const onTouchEnd = () => {
      if (!isPulling && Math.abs(currentOffset) < 0.5) return
      isPulling = false
      const from = currentOffset
      cancelSpring = animateSpring({
        from,
        to: 0,
        velocity: 0,
        ...SPRING_PRESETS.rubberBand,
        onUpdate: (val) => applyTransform(val),
        onComplete: () => {
          applyTransform(0)
          cancelSpring = null
        },
      })
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: true })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchEnd, { passive: true })

    return () => {
      if (cancelSpring) cancelSpring()
      applyTransform(0)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [containerRef, enabled])
}
