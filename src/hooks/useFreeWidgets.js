import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useHomeLayoutStore } from '../stores/homeLayoutStore'
import { clampBox, layoutWidgets, resizeBox, settleBox, snapBox } from '../utils/freeLayout'
import { viewRect } from '../utils/homeMeasure'

const NO_BOXES = {}

export default function useFreeWidgets({ widgets, area, avoid, active, onReveal }) {
  const setWidgets = useHomeLayoutStore(s => s.setWidgets)
  const focusId = useHomeLayoutStore(s => s.focusId)
  const setFocusId = useHomeLayoutStore(s => s.setFocusId)
  const [selectedId, setSelectedId] = useState(null)
  const [preview, setPreview] = useState(null)
  const previewRef = useRef(null)
  const revealRef = useRef(onReveal)
  revealRef.current = onReveal

  const boxes = useMemo(() => area ? layoutWidgets(widgets, area, avoid) : NO_BOXES, [widgets, area, avoid])

  const saveBoxes = useCallback((changed) => {
    setWidgets(all => all.map(widget => changed[widget.id] ? { ...widget, box: changed[widget.id], wide: true } : widget))
  }, [setWidgets])

  useEffect(() => {
    const stored = new Map(useHomeLayoutStore.getState().widgets.map(widget => [widget.id, widget]))
    const added = widgets.filter(widget => boxes[widget.id] && stored.has(widget.id) && !(stored.get(widget.id).box && stored.get(widget.id).wide))
    if (added.length) saveBoxes(Object.fromEntries(added.map(widget => [widget.id, boxes[widget.id]])))
  }, [widgets, boxes, saveBoxes])

  useEffect(() => {
    if (!active) {
      setSelectedId(null)
      return
    }
    if (!focusId || !boxes[focusId]) return
    setFocusId(null)
    setSelectedId(focusId)
    revealRef.current?.(boxes[focusId], focusId)
  }, [active, focusId, boxes, setFocusId])

  const show = (next) => {
    previewRef.current = next
    setPreview(next)
  }
  const othersThan = (id) => Object.keys(boxes).filter(key => key !== id).map(key => boxes[key])

  const dragTo = ({ key, offsetX, offsetY, scale }, root, canvas, page) => {
    const rect = viewRect(root, canvas)
    const others = othersThan(key)
    const at = clampBox({ ...boxes[key], p: page, x: (offsetX - rect.left) / scale, y: (offsetY - rect.top) / scale }, area)
    const near = snapBox(at, others, area)
    const settled = settleBox(near, others, area)
    show({ id: key, box: settled || near, mode: settled ? 'move' : 'blocked' })
  }

  const resize = (id, direction, dx, dy) => {
    show({ id, box: resizeBox(boxes[id], direction, dx, dy, area, othersThan(id)), mode: 'resize' })
  }

  const commit = () => {
    const done = previewRef.current
    show(null)
    if (!done) return true
    if (done.mode === 'blocked') return false
    saveBoxes({ [done.id]: done.box })
    return true
  }

  return {
    widgets,
    area,
    boxes,
    preview,
    selected: widgets.find(widget => widget.id === selectedId) || null,
    select: setSelectedId,
    dragTo,
    resize,
    commit,
    cancel: () => show(null),
  }
}
