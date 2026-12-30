import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { setContextMenuOpen } from '../hooks/useAppGestures'
import { registerOpenPicker } from '../utils/openPicker'
import { moveWidgetTo, removeHomeWidget } from '../utils/homeWidgets'
import { isPageWidget } from '../stores/homeLayoutStore'
import { useAppStore } from '../stores/appStore'

const stop = (e) => e.stopPropagation()
const BAR_ROOM = 250
const BUTTON = 'flex-1 py-2 px-2 rounded-lg border active:scale-95 transition-transform'

export default function WidgetActions({ widget, onClose }) {
  const setActivePage = useAppStore(s => s.setActivePage)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [atTop, setAtTop] = useState(false)
  const onPage = isPageWidget(widget)

  useEffect(() => {
    setContextMenuOpen(true)
    const unregister = registerOpenPicker(() => onCloseRef.current())
    const onPointerDown = (e) => {
      if (!e.target.closest?.('[data-widget-actions], [data-widget-selected]')) onCloseRef.current()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      setContextMenuOpen(false)
      unregister()
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [])

  useLayoutEffect(() => {
    const rect = document.querySelector('[data-widget-selected]')?.getBoundingClientRect()
    if (rect) setAtTop(rect.bottom > window.innerHeight - BAR_ROOM && rect.top > BAR_ROOM)
  }, [widget.box])

  const move = () => {
    const el = document.querySelector('[data-widget-selected]')
    const isFull = Boolean(el) && el.offsetWidth >= el.parentElement.offsetWidth - 4
    moveWidgetTo(widget, onPage ? 'home' : 'page', isFull)
    onClose()
    setActivePage(onPage ? 'home' : 'widgets')
  }

  return createPortal(
    <div
      data-widget-actions
      role="dialog"
      aria-label={`${widget.label} widget`}
      onClick={stop}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      className={`fixed z-[9996] left-1/2 ${atTop ? 'top-16' : 'bottom-28'} -translate-x-1/2 w-[min(22rem,calc(100vw-2rem))] p-3 space-y-2 rounded-2xl bg-[#020617]/95 border border-primary-fixed-dim/40 font-mono-data text-[11px] text-on-surface-variant shadow-[0_0_25px_rgba(var(--primary-rgb),0.35)]`}
    >
      <p className="font-bold uppercase text-primary-fixed-dim truncate">{widget.appLabel}: {widget.label}</p>
      <p>Drag an edge or corner to resize. Drag the widget to move it.</p>
      <div className="flex gap-2">
        <button type="button" onClick={move} className={`${BUTTON} border-primary-fixed-dim/40 text-primary-fixed-dim`}>{onPage ? 'Move to Home' : 'Move to Widgets page'}</button>
        <button type="button" onClick={() => { onClose(); removeHomeWidget(widget) }} className={`${BUTTON} border-error/30 text-error`}>Remove</button>
        <button type="button" onClick={onClose} className={`${BUTTON} border-white/15 text-white`}>Done</button>
      </div>
    </div>,
    document.body
  )
}
