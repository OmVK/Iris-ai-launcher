import { useEffect, useRef } from 'react'
import { homeScale } from '../utils/homeMeasure'

const HANDLES = [
  ['n', 'left-1/2 top-0', 'w-8 h-1.5'],
  ['s', 'left-1/2 top-full', 'w-8 h-1.5'],
  ['w', 'left-0 top-1/2', 'w-1.5 h-8'],
  ['e', 'left-full top-1/2', 'w-1.5 h-8'],
  ['nw', 'left-0 top-0', 'w-3 h-3'],
  ['ne', 'left-full top-0', 'w-3 h-3'],
  ['sw', 'left-0 top-full', 'w-3 h-3'],
  ['se', 'left-full top-full', 'w-3 h-3'],
]

export default function WidgetHandles({ insetLeft, insetRight, onResize, onResizeEnd }) {
  const ref = useRef(null)
  const handlers = useRef({})
  handlers.current = { onResize, onResizeEnd }

  useEffect(() => {
    const el = ref.current
    let start = null
    const take = (e) => {
      if (e.cancelable) e.preventDefault()
      e.stopPropagation()
    }
    const onStart = (e) => {
      const direction = e.target.closest('[data-widget-handle]')?.dataset.widgetHandle
      if (!direction) return
      take(e)
      const touch = e.touches[0]
      start = { direction, x: touch.clientX, y: touch.clientY, scale: homeScale(el.closest('[data-widget-root]')) }
    }
    const onMove = (e) => {
      if (!start) return
      take(e)
      const touch = e.touches[0]
      handlers.current.onResize(start.direction, (touch.clientX - start.x) / start.scale, (touch.clientY - start.y) / start.scale)
    }
    const onEnd = (e) => {
      if (!start) return
      take(e)
      start = null
      handlers.current.onResizeEnd()
    }
    el.addEventListener('touchstart', onStart, { passive: false })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd, { passive: false })
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  return (
    <div ref={ref} data-widget-handles className="absolute inset-0 rounded-3xl border-2 border-primary-fixed-dim pointer-events-none">
      {HANDLES.map(([direction, place, size]) => (
        <span key={direction} data-widget-handle={direction} style={{ marginLeft: direction.includes('w') ? insetLeft : direction.includes('e') ? -insetRight : 0 }} className={`absolute ${place} w-9 h-9 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-auto touch-none`}>
          <span className={`${size} rounded-full bg-primary-fixed-dim shadow-[0_0_8px_rgba(var(--primary-rgb),0.7)]`} />
        </span>
      ))}
    </div>
  )
}
