import { useEffect, useMemo, useRef, useState } from 'react'
import useHomeDrag from './useHomeDrag'
import useFreeWidgets from './useFreeWidgets'
import { useThemeStore } from '../stores/themeStore'
import { isPageWidget, useHomeLayoutStore } from '../stores/homeLayoutStore'
import { cellAtPoint, clampTarget, flowPlacements, itemKey, keyAt, movePlacement, resolvePlacements, rowsOnPage, rowsThatFit, toStoredLayout } from '../utils/homeLayout'
import { cellBox, coveredCells, withCellBoxes } from '../utils/freeLayout'
import { combineOnHome } from '../utils/homePlacement'
import { viewRect } from '../utils/homeMeasure'

const PAGE_DOTS_HEIGHT = 16
const GRID_BOTTOM_PADDING = 16
const ISLAND_GAP = 8

const sameHint = (a, b) => a === b || Boolean(a && b && a.p === b.p && a.c === b.c && a.r === b.r && a.mode === b.mode)

export default function useHomeArrangement({ rootRef, items, columns, rows: flowRows, pages, bottom, rowHeight, activePage, active, onTurnPage, onDragStart, onToast, lockedApps }) {
  const layout = useHomeLayoutStore(s => s.layout)
  const setLayout = useHomeLayoutStore(s => s.setLayout)
  const allWidgets = useHomeLayoutStore(s => s.widgets)
  const [draggingKey, setDraggingKey] = useState(null)
  const [hint, setHint] = useState(null)
  const hintRef = useRef(null)

  const [height, setHeight] = useState(0)
  const [width, setWidth] = useState(0)
  const [areaWidth, setAreaWidth] = useState(0)
  const [paddingTop, setPaddingTop] = useState(0)
  const islandBottom = useThemeStore(s => s.islandBottom)

  useEffect(() => {
    const root = rootRef.current
    const gridEl = root.querySelector('[data-home-grid]')
    const areaEl = root.querySelector('[data-home-area]')
    const measure = () => {
      if (!root.clientHeight) return
      const style = getComputedStyle(root)
      setHeight(root.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom))
      setWidth(gridEl.offsetWidth)
      setAreaWidth(areaEl.offsetWidth)
      setPaddingTop(parseFloat(style.paddingTop))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    observer.observe(gridEl)
    observer.observe(areaEl)
    return () => observer.disconnect()
  }, [rootRef, pages])

  const topInset = Math.max(0, islandBottom + ISLAND_GAP - paddingTop)
  const areaHeight = height - topInset - (pages > 1 ? PAGE_DOTS_HEIGHT : 0)
  const rows = rowsThatFit(areaHeight - GRID_BOTTOM_PADDING, rowHeight, flowRows)
  const area = useMemo(() => areaWidth > 0 && areaHeight > 0 ? { width: areaWidth, height: areaHeight, pages } : null, [areaWidth, areaHeight, pages])
  const cells = useMemo(() => ({ width, left: (areaWidth - width) / 2, columns, rows, rowHeight }), [areaWidth, width, columns, rows, rowHeight])
  const widgets = useMemo(() => {
    const own = allWidgets.filter(widget => !isPageWidget(widget))
    return width ? withCellBoxes(own, layout, cells) : own
  }, [allWidgets, layout, cells, width])
  const arranged = layout !== null || widgets.length > 0
  const start = useMemo(
    () => layout || flowPlacements(items, { columns, rows, pages, flowRows, rowHeight, bottom }),
    [layout, items, columns, rows, pages, flowRows, rowHeight, bottom]
  )
  const needsSpot = widgets.some(widget => !widget.box)
  const avoid = useMemo(
    () => needsSpot && width ? Object.values(resolvePlacements(items, start, { columns, rows, pages })).map(spot => cellBox(spot, cells)) : [],
    [needsSpot, width, items, start, columns, rows, pages, cells]
  )
  const free = useFreeWidgets({ widgets, area, avoid, active, onReveal: box => onTurnPage(box.p + 1) })
  const grid = useMemo(
    () => ({ columns, rows, pages, blocked: coveredCells(Object.values(free.boxes), cells) }),
    [columns, rows, pages, free.boxes, cells]
  )
  const placements = useMemo(() => {
    if (!arranged && !draggingKey) return null
    return resolvePlacements(items, start, grid)
  }, [arranged, draggingKey, items, start, grid])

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

  const isWidget = (key) => Boolean(free.boxes[key])

  useHomeDrag(rootRef, {
    onStart: (key) => {
      onDragStart()
      setDraggingKey(key)
    },
    onCancel: () => {
      free.cancel()
      finish()
    },
    onTurnPage: (side) => {
      const next = activePage + side
      if (next < 1 || next > pages) return false
      onTurnPage(next)
      return true
    },
    onMove: (event) => {
      const { key, x, y, scale } = event
      const page = activePage - 1
      const gridEl = rootRef.current?.querySelector(`[data-home-grid="${page}"]`)
      if (gridEl && isWidget(key)) {
        free.dragTo(event, rootRef.current, gridEl.parentElement, page)
        return
      }
      const moving = placements?.[key]
      if (!gridEl || !moving) return
      const cell = cellAtPoint(x, y, viewRect(rootRef.current, gridEl), {
        columns, rowCount: rowsOnPage(placements, page, rows), rowHeight, scale,
      })
      const target = clampTarget(placements, key, { p: page, c: cell.c, r: cell.r }, grid)
      const under = keyAt(placements, target, key)
      const underItem = under && findItem(under)
      const canCombine = underItem && !findItem(key)?.folder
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
      if (isWidget(key)) {
        if (!free.commit()) onToast('NO ROOM THERE')
        return
      }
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

  return { rows, placements, hint, draggingKey, free, topInset, areaHeight }
}
