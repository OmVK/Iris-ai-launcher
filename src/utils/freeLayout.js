import { GRID_GAP_X, GRID_GAP_Y, GRID_PADDING_X } from './homeLayout.js'

export const WIDGET_GAP = 8
export const MIN_WIDGET_SIZE = 48
const SNAP_DISTANCE = 6
const COVER_TOLERANCE = 4
const PHONE_COLUMNS = 4
const PHONE_ROW = 118
const PHONE_GAP = 16
const MAX_WIDTH = 480
const FULL_WIDTH_TOLERANCE = 4

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export const boxesOverlap = (a, b) => a.p === b.p && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const isFree = (box, others) => !others.some(other => boxesOverlap(box, other))

export function widgetCells({ minWidth, minHeight, cellWidth, cellHeight }) {
  const cells = (wanted, min) => clamp(Number(wanted) || Math.ceil(((Number(min) || 0) + 30) / 70), 1, PHONE_COLUMNS)
  return { w: cells(cellWidth, minWidth), h: cells(cellHeight, minHeight) }
}

export function defaultWidgetSize(info, areaWidth, scale = 1) {
  const width = Math.min(areaWidth, MAX_WIDTH)
  const cells = widgetCells(info)
  const pitch = (width + PHONE_GAP) / PHONE_COLUMNS
  return {
    w: Math.round(clamp(Math.max(cells.w * pitch - PHONE_GAP, (Number(info.minWidth) || 0) / scale), MIN_WIDGET_SIZE, width)),
    h: Math.round(Math.max(cells.h * PHONE_ROW - PHONE_GAP, (Number(info.minHeight) || 0) / scale)),
  }
}

const isBox = (box) => Boolean(box) && ['x', 'y', 'w', 'h'].every(key => Number.isFinite(box[key])) && box.w > 0 && box.h > 0

export function clampBox(box, area) {
  const w = clamp(box.w, Math.min(MIN_WIDGET_SIZE, area.width), area.width)
  const h = clamp(box.h, Math.min(MIN_WIDGET_SIZE, area.height), area.height)
  return {
    p: clamp(Number(box.p) || 0, 0, area.pages - 1),
    x: clamp(box.x, 0, area.width - w),
    y: clamp(box.y, 0, area.height - h),
    w,
    h,
  }
}

const inside = (box, area) => box.x >= 0 && box.y >= 0 && box.x + box.w <= area.width && box.y + box.h <= area.height

export function firstFreeBox(size, taken, area) {
  for (let p = 0; p < area.pages; p++) {
    const others = taken.filter(other => other.p === p)
    const ys = [0, ...others.map(o => o.y + o.h + WIDGET_GAP)].sort((a, b) => a - b)
    const xs = [0, ...others.map(o => o.x + o.w + WIDGET_GAP)].sort((a, b) => a - b)
    for (const y of ys) {
      for (const x of xs) {
        const box = { p, x, y, ...size }
        if (inside(box, area) && isFree(box, others)) return box
      }
    }
  }
  return null
}

export function layoutWidgets(widgets, area, avoid = []) {
  const boxes = {}
  const taken = []
  const put = (id, box) => {
    boxes[id] = box
    taken.push(box)
  }
  const waiting = []
  for (const widget of widgets) {
    if (isBox(widget.box)) put(widget.id, clampBox(widget.box, area))
    else waiting.push(widget)
  }
  for (const widget of waiting) {
    const { w, h } = clampBox({ x: 0, y: 0, w: 160, h: 160, ...widget.size }, area)
    const size = { w, h }
    put(widget.id, firstFreeBox(size, [...taken, ...avoid], area)
      || firstFreeBox(size, taken, area)
      || clampBox({ p: area.pages - 1, x: 0, y: 0, ...size }, area))
  }
  return boxes
}

export function settleBox(box, others, area) {
  if (isFree(box, others)) return box
  const near = others.filter(other => other.p === box.p)
  const xs = [box.x, 0, area.width - box.w, ...near.flatMap(o => [o.x - box.w - WIDGET_GAP, o.x + o.w + WIDGET_GAP])]
  const ys = [box.y, 0, ...near.flatMap(o => [o.y - box.h - WIDGET_GAP, o.y + o.h + WIDGET_GAP])]
  let best = null
  let bestDistance = Infinity
  for (const x of xs) {
    for (const y of ys) {
      const spot = { ...box, x, y }
      const distance = Math.hypot(x - box.x, y - box.y)
      if (distance < bestDistance && inside(spot, area) && isFree(spot, near)) {
        best = spot
        bestDistance = distance
      }
    }
  }
  return best
}

function snap(value, targets) {
  let best = value
  let bestDistance = SNAP_DISTANCE
  for (const target of targets) {
    const distance = Math.abs(target - value)
    if (distance < bestDistance) {
      best = target
      bestDistance = distance
    }
  }
  return best
}

export function snapBox(box, others, area) {
  const near = others.filter(other => other.p === box.p)
  return {
    ...box,
    x: snap(box.x, [0, area.width - box.w, (area.width - box.w) / 2, ...near.map(o => o.x)]),
    y: snap(box.y, [0, area.height - box.h, ...near.map(o => o.y)]),
  }
}

export function resizeBox(from, direction, dx, dy, area, others) {
  const obstacles = others.filter(other => other.p === from.p && !boxesOverlap(from, other))
  const right0 = from.x + from.w
  const bottom0 = from.y + from.h
  const beside = obstacles.filter(o => o.y < bottom0 && from.y < o.y + o.h)
  const stacked = obstacles.filter(o => o.x < right0 && from.x < o.x + o.w)
  const maxRight = Math.min(area.width, ...beside.filter(o => o.x >= right0).map(o => o.x))
  const minLeft = Math.max(0, ...beside.filter(o => o.x + o.w <= from.x).map(o => o.x + o.w))
  const maxBottom = Math.min(area.height, ...stacked.filter(o => o.y >= bottom0).map(o => o.y))
  const minTop = Math.max(0, ...stacked.filter(o => o.y + o.h <= from.y).map(o => o.y + o.h))

  const apply = (moveX, moveY) => {
    let left = from.x
    let right = right0
    let top = from.y
    let bottom = bottom0
    if (direction.includes('e')) right = clamp(snap(right + moveX, [maxRight]), left + MIN_WIDGET_SIZE, maxRight)
    if (direction.includes('w')) left = clamp(snap(left + moveX, [minLeft]), minLeft, right - MIN_WIDGET_SIZE)
    if (direction.includes('s')) bottom = clamp(snap(bottom + moveY, [maxBottom]), top + MIN_WIDGET_SIZE, maxBottom)
    if (direction.includes('n')) top = clamp(snap(top + moveY, [minTop]), minTop, bottom - MIN_WIDGET_SIZE)
    return { p: from.p, x: left, y: top, w: right - left, h: bottom - top }
  }
  return [apply(dx, dy), apply(dx, 0), apply(0, dy)].find(box => isFree(box, obstacles)) || from
}

export function cellBox({ p, c, r, w = 1, h = 1 }, { width, columns, rowHeight, left = 0 }) {
  const pitchX = (width - 2 * GRID_PADDING_X + GRID_GAP_X) / columns
  return {
    p,
    x: left + GRID_PADDING_X + c * pitchX,
    y: r * (rowHeight + GRID_GAP_Y),
    w: w * pitchX - GRID_GAP_X,
    h: h * (rowHeight + GRID_GAP_Y) - GRID_GAP_Y,
  }
}

export function coveredCells(boxes, { rows, ...grid }) {
  const cells = []
  for (const box of boxes) {
    const solid = { p: box.p, x: box.x + COVER_TOLERANCE, y: box.y + COVER_TOLERANCE, w: box.w - 2 * COVER_TOLERANCE, h: box.h - 2 * COVER_TOLERANCE }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < grid.columns; c++) {
        const cell = { p: box.p, c, r, w: 1, h: 1 }
        if (boxesOverlap(solid, cellBox(cell, grid))) cells.push(cell)
      }
    }
  }
  return cells
}

export function withCellBoxes(widgets, layout, grid) {
  const { left = 0, width } = grid
  return widgets.map(widget => {
    if (widget.box && !widget.wide) {
      const isFull = widget.box.w >= width - FULL_WIDTH_TOLERANCE
      return { ...widget, box: isFull ? { ...widget.box, x: 0, w: width + 2 * left } : { ...widget.box, x: widget.box.x + left } }
    }
    const cell = layout?.[widget.id]
    if (widget.box || widget.size || !widget.w) return widget
    const box = cellBox({ p: 0, c: 0, r: 0, ...cell, w: widget.w, h: widget.h }, grid)
    return cell ? { ...widget, box } : { ...widget, size: { w: box.w, h: box.h } }
  })
}
