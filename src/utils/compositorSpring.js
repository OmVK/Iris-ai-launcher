import { animateSpring } from './springPhysics.js'

const STEP = 1 / 120
const MAX_STEPS = 240
const movers = new Set()

export function setMoving(key, on) {
  if (on) movers.add(key)
  else movers.delete(key)
  if (typeof document !== 'undefined') document.documentElement?.classList.toggle('iris-moving', movers.size > 0)
}

export function isMoving() {
  return movers.size > 0
}

export function springPath({ from, to, velocity = 0, stiffness, damping, mass = 1, precision = 0.001, velocityPrecision = 0.01 }) {
  const path = [{ p: from, v: velocity }]
  const h = STEP / 4
  let p = from
  let v = velocity
  while (path.length < MAX_STEPS) {
    for (let i = 0; i < 4; i++) {
      v += ((-stiffness * (p - to) - damping * v) / mass) * h
      p += v * h
    }
    if (Math.abs(p - to) < precision && Math.abs(v) < velocityPrecision) break
    path.push({ p, v })
  }
  path.push({ p: to, v: 0 })
  return path
}

function write({ el, style }, p) {
  const { transform, opacity } = style(p)
  if (transform !== undefined) el.style.transform = transform
  if (opacity !== undefined) el.style.opacity = opacity
}

export function runSpring({ tracks, spring, reach, onDone }) {
  const key = {}
  const live = tracks.filter(t => t.el)
  let state = { p: spring.from, v: spring.velocity || 0 }
  let done = false
  let cancel = null
  const complete = () => {
    if (done) return
    done = true
    cancel?.()
    live.forEach(t => write(t, spring.to))
    state = { p: spring.to, v: 0 }
    setMoving(key, false)
    onDone?.()
  }
  setMoving(key, true)
  cancel = animateSpring({
    ...spring,
    onUpdate: (p, v) => {
      if (done) return
      state = { p, v }
      live.forEach(t => write(t, p))
      if (reach?.(p)) complete()
    },
    onComplete: complete,
  })
  return () => {
    if (!done) {
      done = true
      cancel()
      setMoving(key, false)
    }
    return state
  }
}

export function timeToReach(path, value) {
  const i = path.findIndex(s => s.p > value)
  return i < 0 ? 0 : i * STEP * 1000
}
