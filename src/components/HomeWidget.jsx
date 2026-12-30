import { useEffect, useRef, useState } from 'react'
import { appWidgetPicture, hideAppWidget, showAppWidget, touchAppWidget, useAppWidgetStore } from '../utils/appWidgets'
import { homeScale } from '../utils/homeMeasure'
import { restoreHomeWidget } from '../utils/homeWidgets'
import HapticFeedback from '../utils/HapticFeedback'
import WidgetHandles from './WidgetHandles'

const SCROLL_START = 6

function useWidgetSize(ref, widgetId) {
  useEffect(() => {
    const el = ref.current
    const measure = () => {
      if (!el.offsetWidth || !el.offsetHeight) return
      const ratio = (window.devicePixelRatio || 1) * homeScale(el.closest('[data-widget-root]'))
      showAppWidget(widgetId, Math.round(el.offsetWidth * ratio), Math.round(el.offsetHeight * ratio))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      observer.disconnect()
      hideAppWidget(widgetId)
    }
  }, [ref, widgetId])
}

function useWidgetScroll(ref, widgetId, scrollable) {
  useEffect(() => {
    const el = ref.current
    if (!scrollable) return undefined
    let start = null
    let scrolling = false
    let frame = 0
    let last = null

    const share = (touch) => {
      const rect = el.getBoundingClientRect()
      return [(touch.clientX - rect.left) / rect.width, (touch.clientY - rect.top) / rect.height]
    }
    const onStart = (e) => {
      start = e.touches.length === 1 ? { touch: e.touches[0], x: e.touches[0].clientX, y: e.touches[0].clientY, at: share(e.touches[0]) } : null
      scrolling = false
    }
    const onMove = (e) => {
      if (!start) return
      const touch = e.touches[0]
      const dx = Math.abs(touch.clientX - start.x)
      const dy = Math.abs(touch.clientY - start.y)
      if (!scrolling) {
        if (dx > SCROLL_START && dx >= dy) start = null
        if (!start || dy <= SCROLL_START) return
        scrolling = true
        touchAppWidget(widgetId, 'down', ...start.at)
      }
      if (e.cancelable) e.preventDefault()
      e.stopPropagation()
      last = share(touch)
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0
        if (scrolling) touchAppWidget(widgetId, 'move', ...last)
      })
    }
    const onEnd = () => {
      if (scrolling) touchAppWidget(widgetId, 'up', ...last)
      scrolling = false
      start = null
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [ref, widgetId, scrollable])
}

export default function HomeWidget({ widget, style, isSelected, insetLeft, insetRight, onSelect, onResize, onResizeEnd }) {
  const ref = useRef(null)
  const picture = useAppWidgetStore(s => s.pictures[widget.widgetId])
  const missing = useAppWidgetStore(s => s.missing.includes(widget.widgetId))
  const [problem, setProblem] = useState('')
  useWidgetSize(ref, widget.widgetId)
  useWidgetScroll(ref, widget.widgetId, Boolean(picture?.scrollable))

  const handleClick = (e) => {
    e.stopPropagation()
    if (isSelected) return
    if (missing) {
      setProblem('')
      restoreHomeWidget(widget).catch(error => {
        if (error?.code !== 'CANCELLED') setProblem(error?.message || 'This widget could not be added.')
      })
      return
    }
    const rect = ref.current.getBoundingClientRect()
    touchAppWidget(widget.widgetId, 'tap', (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
  }

  const handleContextMenu = (e) => {
    e.preventDefault()
    HapticFeedback.medium()
    onSelect(widget.id)
  }

  return (
    <div
      ref={ref}
      role="button"
      aria-label={`${widget.appLabel} widget, ${widget.label}`}
      data-home-key={widget.id}
      data-widget-selected={isSelected || undefined}
      data-no-arc
      style={style}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      className="select-none pointer-events-auto cursor-pointer"
    >
      {picture && !missing ? (
        <img src={appWidgetPicture(widget.widgetId, picture.version)} alt="" draggable={false} className="w-full h-full rounded-3xl" />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-2 text-center rounded-3xl bg-[#020617]/60 border border-dashed border-primary-fixed-dim/30 text-[10.5px] text-on-surface-variant">
          <span className="truncate max-w-full text-primary-fixed-dim">{widget.appLabel}</span>
          <span>{problem || (missing ? 'Tap to add this widget again' : 'Loading widget')}</span>
        </div>
      )}
      {isSelected && <WidgetHandles insetLeft={insetLeft} insetRight={insetRight} onResize={(direction, dx, dy) => onResize(widget.id, direction, dx, dy)} onResizeEnd={onResizeEnd} />}
    </div>
  )
}
