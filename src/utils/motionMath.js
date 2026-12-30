const SOFT_LIMIT = 26

export const GESTURE_ORIGINS = {
  swipe_up: { kind: 'slide', x: 0, y: 1 },
  swipe_down: { kind: 'slide', x: 0, y: -1 },
  swipe_left: { kind: 'slide', x: 1, y: 0 },
  swipe_right: { kind: 'slide', x: -1, y: 0 },
  two_finger_swipe_up: { kind: 'slide', x: 0, y: 1 },
  two_finger_swipe_down: { kind: 'slide', x: 0, y: -1 },
  double_tap: { kind: 'zoom', from: 0.84 },
  long_press_empty: { kind: 'zoom', from: 0.84 },
  pinch_in: { kind: 'zoom', from: 1.16 },
}

export const CENTER = GESTURE_ORIGINS.double_tap

export function originSide(origin) {
  if (origin?.kind !== 'slide') return 'center'
  if (origin.y) return origin.y > 0 ? 'bottom' : 'top'
  return origin.x > 0 ? 'right' : 'left'
}

export function exitFor(gestureOrigin, openedFrom) {
  if (gestureOrigin?.kind === 'slide') return { kind: 'slide', x: -gestureOrigin.x, y: -gestureOrigin.y }
  return openedFrom || CENTER
}

export function dragAlong(origin, dx, dy) {
  return -(dx * origin.x + dy * origin.y)
}

export function dragOpens(along, velocity) {
  if (velocity < -0.25) return false
  return along > 38 || (velocity > 0.2 && along > 14)
}

const lerp = (a, b, t) => a + (b - a) * t

function eased(p, curve) {
  if (p <= 0) return 0
  return p >= 1 ? 1 + (p - 1) * 0.35 : curve(p)
}

export function genieQuad(p, icon, width, height) {
  const lead = eased(p, t => 1 - Math.pow(1 - t, 1.6))
  const trail = eased(p, t => Math.pow(t, 1.7))
  const fromBelow = (icon.top + icon.bottom) / 2 > height / 2
  const top = fromBelow ? lead : trail
  const bottom = fromBelow ? trail : lead
  return [
    [lerp(icon.left, 0, top), lerp(icon.top, 0, top)],
    [lerp(icon.right, width, top), lerp(icon.top, 0, top)],
    [lerp(icon.right, width, bottom), lerp(icon.bottom, height, bottom)],
    [lerp(icon.left, 0, bottom), lerp(icon.bottom, height, bottom)],
  ]
}

export function quadMatrix(quad, width, height) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const dy3 = y0 - y1 + y2 - y3
  const den = dx1 * dy2 - dx2 * dy1 || 1
  const g = (dx3 * dy2 - dx2 * dy3) / den
  const h = (dx1 * dy3 - dx3 * dy1) / den
  return [
    (x1 - x0 + g * x1) / width, (y1 - y0 + g * y1) / width, 0, g / width,
    (x3 - x0 + h * x3) / height, (y3 - y0 + h * y3) / height, 0, h / height,
    0, 0, 1, 0,
    x0, y0, 0, 1,
  ]
}

function slidePast(px) {
  return px >= 0 ? px : (px * SOFT_LIMIT) / (SOFT_LIMIT - px)
}

export function surfaceStyle(origin, p, { width, height, travel }) {
  if (origin.kind === 'icon') {
    const m = quadMatrix(genieQuad(p, origin.rect, width, height), width, height)
    return { transform: `matrix3d(${m.map(n => +n.toFixed(8)).join(',')})`, opacity: Math.max(0, Math.min(1, p * 5)) }
  }
  if (origin.kind === 'slide') {
    const left = slidePast((1 - p) * travel)
    return { transform: `translate3d(${(origin.x * left).toFixed(2)}px, ${(origin.y * left).toFixed(2)}px, 0)`, opacity: 1 }
  }
  const s = lerp(origin.from, 1, p)
  return { transform: `scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`, opacity: Math.max(0, Math.min(1, p * 1.6)) }
}
