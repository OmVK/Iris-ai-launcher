import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useHomeDrag from './useHomeDrag'
import { useHomeLayoutStore } from '../stores/homeLayoutStore'
import { cellAtPoint, clampTarget, flowPlacements, itemKey, keyAt, movePlacement, resizePlacement, resolvePlacements, rowsOnPage, rowsThatFit, toStoredLayout } from '../utils/homeLayout'
import { combineOnHome } from '../utils/homePlacement'
import { viewRect } from '../utils/homeMeasure'

const PAGE_DOTS_HEIGHT = 16
const GRID_BOTTOM_PADDING = 16

const sameHint = (a, b) => a === b || Boolean(a && b && a.p === b.p && a.c === b.c && a.r === b.r && a.mode === b.mode)

export default function useHomeArrangement({ rootRef, items, columns, rows: flowRows, pages, bottom, rowHeight, activePage, onTurnPage, onDragStart, onToast, lockedApps }) {
  const layout = useHomeLayoutStore(s => s.layout)
  const setLayout = useHomeLayoutStore(s => s.setLayout)
  const setWidgets = useHomeLayoutStore(s => s.setWidgets)
  const [draggingKey, setDraggingKey] = useState(null)
  const [hint, setHint] = useState(null)
  const hintRef = useRef(null)

  const [height, setHeight] = useState(0)

  useEffect(() => {
    const root = rootRef.current
    const measure = () => {
      if (!root.clientHeight) return
      const style = getComputedStyle(root)
      setHeight(root.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [rootRef])

  const rows = rowsThatFit(height - GRID_BOTTOM_PADDING - (pages > 1 ? PAGE_DOTS_HEIGHT : 0), rowHeight, flowRows)
  const arranged = layout !== null || items.some(item => item.widget)
  const grid = useMemo(() => ({ columns, rows, pages }), [columns, rows, pages])
  const placements = useMemo(() => {
    if (!arranged && !draggingKey) return null
    const start = layout || flowPlacements(items.filter(item => !item.widget), { ...grid, flowRows, rowHeight, bottom })
    return resolvePlacements(items, start, grid)
  }, [arranged, draggingKey, items, layout, grid, flowRows, rowHeight, bottom])

  const showHint = (next) => {
    if (sameHint(hintRef.current, next)) return
    hintRef.current = next
    setHint(next)
  }

  const findItem = (key) => items.find(item => itemKey(item) === key)
  const savePlacements = (next) => setLayout(toStoredLayout(next, layout, lockedApps))

  const finish = () => {
    hintRef.current = null
    setHint(null)
    setDraggingKey(null)
  }

  useHomeDrag(rootRef, {
    onStart: (key) => {
      onDragStart()
      setDraggingKey(key)
    },
    onCancel: finish,
    onTurnPage: (side) => {
      const next = activePage + side
      if (next < 1 || next > pages) return false
      onTurnPage(next)
      return true
    },
    onMove: ({ key, x, y, offsetX, offsetY, scale }) => {
      const page = activePage - 1
      const gridEl = rootRef.current?.querySelector(`[data-home-grid="${page}"]`)
      const moving = placements?.[key]
      if (!gridEl || !moving) return
      const large = moving.w * moving.h > 1
      const half = (rowHeight * scale) / 2
      const cell = cellAtPoint(large ? offsetX + half : x, large ? offsetY + half : y, viewRect(rootRef.current, gridEl), {
        columns, rowCount: rowsOnPage(placements, page, rows), rowHeight, scale,
      })
      const target = clampTarget(placements, key, { p: page, c: cell.c, r: cell.r }, grid)
      const under = large ? null : keyAt(placements, target, key)
      const underItem = under && findItem(under)
      const canCombine = underItem && !underItem.widget && !findItem(key)?.folder
      if (canCombine && cell.centered) {
        showHint({ ...target, mode: 'folder', under })
      } else {
        const stays = target.p === moving.p && target.c === moving.c && target.r === moving.r
        showHint({ ...target, mode: stays || movePlacement(placements, key, target, grid) ? 'move' : 'blocked' })
      }
    },
    onDrop: (key) => {
      const target = hintRef.current
      finish()
      if (!target || !placements) return
      if (target.mode === 'blocked') {
        onToast('NO ROOM THERE')
        return
      }
      if (target.mode === 'folder') {
        const folderId = combineOnHome(findItem(key), findItem(target.under))
        const next = { ...placements, [folderId]: placements[target.under] }
        delete next[key]
        if (target.under !== folderId) delete next[target.under]
        savePlacements(next)
        onToast(target.under === folderId ? 'ADDED TO FOLDER' : 'FOLDER CREATED. TAP IT TO NAME IT')
        return
      }
      const next = movePlacement(placements, key, target, grid)
      if (next) savePlacements(next)
    },
  })

  const resizeItem = useCallback((key, size) => {
    const next = placements && resizePlacement(placements, key, size, grid)
    if (!next) return false
    const { w, h } = next[key]
    setWidgets(widgets => widgets.map(widget => widget.id === key ? { ...widget, w, h } : widget))
    setLayout(toStoredLayout(next, layout, lockedApps))
    return true
  }, [placements, layout, grid, lockedApps, setLayout, setWidgets])

  return { rows, placements, hint, draggingKey, resizeItem }
}
