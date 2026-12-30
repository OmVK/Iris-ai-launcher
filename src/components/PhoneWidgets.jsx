import { useEffect, useMemo, useRef, useState } from 'react'
import useFreeWidgets from '../hooks/useFreeWidgets'
import useHomeDrag from '../hooks/useHomeDrag'
import { isPageWidget, useHomeLayoutStore } from '../stores/homeLayoutStore'
import { setAppWidgetsActive } from '../utils/appWidgets'
import FreeWidgets from './FreeWidgets'
import WidgetActions from './WidgetActions'

const DRAG_ROOM = 160
const PAGE_MARGIN = 16

export default function PhoneWidgets({ rootRef, active, powerSaveMode }) {
  const canvasRef = useRef(null)
  const [width, setWidth] = useState(0)
  const [draggingId, setDraggingId] = useState(null)
  const allWidgets = useHomeLayoutStore(s => s.widgets)
  const widgets = useMemo(() => allWidgets.filter(isPageWidget), [allWidgets])
  const area = useMemo(() => width ? { width, height: Infinity, pages: 1 } : null, [width])
  const hasWidgets = widgets.length > 0

  const reveal = (_box, id) => requestAnimationFrame(() => {
    canvasRef.current?.querySelector(`[data-home-key="${id}"]`)?.scrollIntoView({ block: 'center' })
  })
  const free = useFreeWidgets({ widgets, area, active, onReveal: reveal })

  useEffect(() => {
    const el = canvasRef.current
    const measure = () => { if (el.offsetWidth) setWidth(el.offsetWidth) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setAppWidgetsActive('page', active && hasWidgets)
    return () => setAppWidgetsActive('page', false)
  }, [active, hasWidgets, powerSaveMode])

  useHomeDrag(canvasRef, {
    onStart: setDraggingId,
    onCancel: () => { setDraggingId(null); free.cancel() },
    onTurnPage: () => false,
    onMove: (event) => free.dragTo(event, rootRef.current, canvasRef.current, 0),
    onDrop: () => { setDraggingId(null); free.commit() },
  }, rootRef)

  const shown = [...Object.values(free.boxes), ...(free.preview ? [free.preview.box] : [])]
  const height = shown.reduce((max, box) => Math.max(max, box.y + box.h), 0) + (draggingId ? DRAG_ROOM : 0)

  return (
    <>
      <div ref={canvasRef} style={{ height }} className={`relative w-full ${hasWidgets ? 'mt-4' : ''}`}>
        <FreeWidgets free={free} margin={PAGE_MARGIN} />
      </div>
      {free.selected && !free.preview && <WidgetActions widget={free.selected} onClose={() => free.select(null)} />}
    </>
  )
}
