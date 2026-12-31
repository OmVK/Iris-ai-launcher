import { runSpring } from './compositorSpring'
import { surfaceStyle } from './motionMath'
import { motionPace } from './motionOrigin'

const OPEN = { stiffness: 230, damping: 22 }
const CLOSE = { stiffness: 300, damping: 34 }

export function measureSurface(el, origin) {
  el.style.transform = 'none'
  const rect = el.getBoundingClientRect()
  const zoom = rect.width / (el.offsetWidth || rect.width) || 1
  const width = rect.width / zoom
  const height = rect.height / zoom
  let local = origin
  if (origin.kind === 'icon') {
    const r = origin.rect
    local = {
      kind: 'icon',
      rect: {
        left: (r.left - rect.left) / zoom,
        right: (r.right - rect.left) / zoom,
        top: (r.top - rect.top) / zoom,
        bottom: (r.bottom - rect.top) / zoom,
      },
    }
  }
  const across = origin.x > 0 ? window.innerWidth - rect.left : rect.right
  const down = origin.y > 0 ? window.innerHeight - rect.top : rect.bottom
  return { origin: local, size: { width, height, travel: Math.max(1, (origin.x ? across : down) / zoom) } }
}

function underStyle(p) {
  const shown = Math.max(0, Math.min(1, p))
  const s = (1 - shown * 0.06).toFixed(4)
  return { transform: `scale3d(${s}, ${s}, 1)`, opacity: (1 - shown).toFixed(3) }
}

function surfaceTracks(el, measured, { under, scrim } = {}) {
  return [
    { el, style: (p) => {
      const { transform, opacity } = surfaceStyle(measured.origin, p, measured.size)
      return { transform, opacity: opacity.toFixed(3) }
    } },
    { el: under, style: underStyle },
    { el: scrim, style: (p) => ({ opacity: Math.max(0, Math.min(1, p)).toFixed(3) }) },
  ]
}

export function placeSurface(el, measured, p, layers) {
  el.style.transformOrigin = measured.origin.kind === 'icon' ? '0 0' : ''
  surfaceTracks(el, measured, layers).forEach((track) => {
    if (!track.el) return
    const { transform, opacity } = track.style(p)
    if (transform !== undefined) {
      track.el.style.transform = transform
      track.el.style.willChange = 'transform, opacity'
    } else {
      track.el.style.willChange = 'opacity'
    }
    track.el.style.opacity = opacity
  })
}

export function clearSurface(el) {
  if (!el) return
  el.style.transform = ''
  el.style.transformOrigin = ''
  el.style.opacity = ''
  el.style.willChange = ''
}

export function springSurface({ el, measured, layers, from, open, velocity = 0, onDone }) {
  const pace = motionPace()
  const preset = open ? OPEN : CLOSE
  placeSurface(el, measured, from, layers)
  const spring = {
    from,
    to: open ? 1 : 0,
    velocity,
    stiffness: preset.stiffness * pace * pace,
    damping: preset.damping * pace,
    precision: 0.001,
    velocityPrecision: 0.01,
  }
  return runSpring({ tracks: surfaceTracks(el, measured, layers), spring, reach: open ? undefined : (p) => p <= 0, onDone })
}
