export const GRID_GAP_X = 16
export const GRID_GAP_Y = 20
export const GRID_PADDING_X = 8

export const itemKey = (item) => item.widget?.id || item.folder?.id || item.packageId

function sizeOf(item, columns) {
  if (!item.widget) return { w: 1, h: 1 }
  return {
    w: Math.max(1, Math.min(columns, Number(item.widget.w) || 1)),
    h: Math.max(1, Number(item.widget.h) || 1),
  }
}

const overlaps = (a, b) => a.p === b.p && a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h

const isFree = (spot, taken) => !taken.some(other => overlaps(spot, other))

function firstFreeSpot(size, taken, { columns, rows, pages }) {
  for (let p = 0; p < pages; p++) {
    for (let r = 0; r + size.h <= rows; r++) {
      for (let c = 0; c + size.w <= columns; c++) {
        const spot = { p, c, r, ...size }
        if (isFree(spot, taken)) return spot
      }
    }
  }
  for (let r = 0; ; r++) {
    for (let c = 0; c + size.w <= columns; c++) {
      const spot = { p: pages - 1, c, r, ...size }
      if (isFree(spot, taken)) return spot
    }
  }
}

function nearestFreeSpot(from, taken, { columns, rows }) {
  let best = null
  let bestDistance = Infinity
  for (let r = 0; r + from.h <= rows; r++) {
    for (let c = 0; c + from.w <= columns; c++) {
      const spot = { ...from, c, r }
      const distance = Math.hypot(c - from.c, r - from.r)
      if (distance < bestDistance && isFree(spot, taken)) {
        best = spot
        bestDistance = distance
      }
    }
  }
  return best
}

function storedSpot(item, layout, { columns, rows, pages }) {
  const saved = layout?.[itemKey(item)]
  if (!saved || ![saved.p, saved.c, saved.r].every(n => Number.isInteger(n) && n >= 0)) return null
  const spot = { p: saved.p, c: saved.c, r: saved.r, ...sizeOf(item, columns) }
  const fits = spot.p === pages - 1 ? spot.r < 40 : spot.r + spot.h <= rows
  return spot.p < pages && spot.c + spot.w <= columns && fits ? spot : null
}

export function resolvePlacements(items, layout, grid) {
  const placements = {}
  const taken = []
  const put = (item, spot) => {
    placements[itemKey(item)] = spot
    taken.push(spot)
  }
  const ordered = [...items.filter(i => i.widget), ...items.filter(i => !i.widget)]
  const waiting = []
  for (const item of ordered) {
    const spot = storedSpot(item, layout, grid)
    if (spot && isFree(spot, taken)) put(item, spot)
    else waiting.push(item)
  }
  for (const item of waiting) put(item, firstFreeSpot(sizeOf(item, grid.columns), taken, grid))
  return placements
}

export function rowsThatFit(height, rowHeight, minimum) {
  return Math.max(minimum, Math.min(40, Math.floor((height + GRID_GAP_Y) / (rowHeight + GRID_GAP_Y)) || 0))
}

export function flowPlacements(items, { columns, rows, pages, flowRows = rows, rowHeight = 69, bottom = false }) {
  const placements = {}
  const perPage = columns * flowRows
  const pitch = rowHeight + GRID_GAP_Y
  for (let p = 0; p < pages; p++) {
    const pageItems = items.slice(p * perPage, p === pages - 1 ? undefined : (p + 1) * perPage)
    const used = Math.ceil(pageItems.length / columns)
    const spare = Math.max(0, rows - used)
    const emptyBelow = Math.max(0, flowRows - used) * GRID_GAP_Y
    const top = Math.min(spare, Math.max(0, Math.round((bottom ? spare * pitch - emptyBelow : (spare * pitch - emptyBelow) / 2) / pitch)))
    pageItems.forEach((item, i) => {
      placements[itemKey(item)] = { p, c: i % columns, r: top + Math.floor(i / columns), w: 1, h: 1 }
    })
  }
  return placements
}

export function rowsOnPage(placements, page, rows) {
  return Object.values(placements).reduce((max, spot) => spot.p === page ? Math.max(max, spot.r + spot.h) : max, rows)
}

export function keyAt(placements, cell, exceptKey) {
  const spot = { w: 1, h: 1, ...cell }
  return Object.keys(placements).find(key => key !== exceptKey && overlaps(placements[key], spot)) || null
}

export function clampTarget(placements, key, target, { columns, rows }) {
  const moving = placements[key]
  if (!moving) return null
  const rowCount = rowsOnPage(placements, target.p, rows)
  return {
    p: target.p,
    c: Math.max(0, Math.min(columns - moving.w, target.c)),
    r: Math.max(0, Math.min(Math.max(0, rowCount - moving.h), target.r)),
    w: moving.w,
    h: moving.h,
  }
}

export function movePlacement(placements, key, target, grid) {
  const from = placements[key]
  const to = clampTarget(placements, key, target, grid)
  if (!to) return null
  if (to.p === from.p && to.c === from.c && to.r === from.r) return null

  const hit = Object.keys(placements).filter(other => other !== key && overlaps(placements[other], to))
  if (from.w * from.h === 1 && hit.some(other => placements[other].w * placements[other].h > 1)) return null

  const next = { ...placements, [key]: to }
  if (hit.length === 1 && placements[hit[0]].w === from.w && placements[hit[0]].h === from.h) {
    next[hit[0]] = { ...from }
    if (!overlaps(from, to)) return next
  }
  const taken = Object.keys(next).filter(other => !hit.includes(other)).map(other => next[other])
  for (const other of hit) {
    const rows = rowsOnPage(placements, to.p, grid.rows)
    const spot = nearestFreeSpot(placements[other], taken, { columns: grid.columns, rows })
    if (!spot) return null
    next[other] = spot
    taken.push(spot)
  }
  return next
}

export function resizePlacement(placements, key, size, grid) {
  const from = placements[key]
  if (!from) return null
  const w = Math.max(1, Math.min(grid.columns, size.w))
  const h = Math.max(1, Math.min(grid.rows, size.h))
  const to = {
    p: from.p,
    c: Math.min(from.c, grid.columns - w),
    r: Math.min(from.r, Math.max(0, grid.rows - h)),
    w,
    h,
  }
  const next = { ...placements, [key]: to }
  const hit = Object.keys(placements).filter(other => other !== key && overlaps(placements[other], to))
  const taken = Object.keys(next).filter(other => !hit.includes(other)).map(other => next[other])
  for (const other of hit) {
    const spot = nearestFreeSpot(placements[other], taken, grid)
    if (!spot) return null
    next[other] = spot
    taken.push(spot)
  }
  return next
}

export function toStoredLayout(placements, previous, keepKeys = []) {
  const layout = {}
  for (const key of keepKeys) if (previous?.[key]) layout[key] = previous[key]
  for (const [key, { p, c, r }] of Object.entries(placements)) layout[key] = { p, c, r }
  return layout
}

export function cellAtPoint(x, y, rect, { columns, rowCount, rowHeight, scale = 1 }) {
  const left = rect.left + GRID_PADDING_X * scale
  const gapX = GRID_GAP_X * scale
  const pitchX = (rect.width - 2 * GRID_PADDING_X * scale + gapX) / columns
  const pitchY = (rowHeight + GRID_GAP_Y) * scale
  const fx = (x - left + gapX / 2) / pitchX
  const fy = (y - rect.top + (GRID_GAP_Y * scale) / 2) / pitchY
  const c = Math.max(0, Math.min(columns - 1, Math.floor(fx)))
  const r = Math.max(0, Math.min(rowCount - 1, Math.floor(fy)))
  const centered = Math.hypot((fx - c - 0.5) * pitchX, (fy - r - 0.5) * pitchY) < 0.36 * Math.min(pitchX, pitchY)
  return { c, r, centered }
}

export function widgetSpan({ minWidth, minHeight }, { width, columns, rows, rowHeight }) {
  const pitchX = (Math.min(width, 384) - 2 * GRID_PADDING_X + GRID_GAP_X) / columns
  const span = (size, gap, pitch, max) => Math.max(1, Math.min(max, Math.ceil(((Number(size) || 0) + gap) / pitch - 0.15)))
  return {
    w: span(minWidth, GRID_GAP_X, pitchX, columns),
    h: span(minHeight, GRID_GAP_Y, rowHeight + GRID_GAP_Y, rows),
  }
}
