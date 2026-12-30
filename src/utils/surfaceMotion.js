import { animateSpring } from './springPhysics'
import { surfaceStyle } from './motionMath'
import { markMoving } from './drawerSheet'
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

export function placeSurface(el, measured, p, { under, scrim } = {}) {
  const { transform, opacity } = surfaceStyle(measured.origin, p, measured.size)
  const shown = Math.max(0, Math.min(1, p))
  el.style.transformOrigin = measured.origin.kind === 'icon' ? '0 0' : ''
  el.style.transform = transform
  el.style.opacity = opacity.toFixed(3)
  el.style.willChange = 'transform, opacity'
  if (scrim) scrim.style.opacity = shown.toFixed(3)
  if (under) {
    const s = (1 - shown * 0.06).toFixed(4)
    under.style.transform = `scale3d(${s}, ${s}, 1)`
    under.style.opacity = (1 - shown).toFixed(3)
    under.style.willChange = 'transform, opacity'
  }
  markMoving()
}

export function clearSurface(el) {
  if (!el) return
  el.style.transform = ''
  el.style.transformOrigin = ''
  el.style.opacity = ''
  el.style.willChange = ''
}

export function springSurface({ from, open, velocity = 0, onUpdate, onDone }) {
  const pace = motionPace()
  const preset = open ? OPEN : CLOSE
  return animateSpring({
    from,
    to: open ? 1 : 0,
    velocity,
    stiffness: preset.stiffness * pace * pace,
    damping: preset.damping * pace,
    precision: 0.002,
    velocityPrecision: 0.02,
    onUpdate: (p, v) => onUpdate(open ? p : Math.max(0, p), v),
    onComplete: onDone,
  })
}
