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

export function pathAt(path, ms) {
  const at = Math.max(0, Math.min(path.length - 1, ms / (STEP * 1000)))
  const i = Math.floor(at)
  const a = path[i]
  const b = path[Math.min(i + 1, path.length - 1)]
  return { p: a.p + (b.p - a.p) * (at - i), v: a.v + (b.v - a.v) * (at - i) }
}

function reducedByUser() {
  try { return localStorage.getItem('iris_reduce_motion') === 'true' } catch { return false }
}

function write({ el, style }, p) {
  const { transform, opacity } = style(p)
  if (transform !== undefined) el.style.transform = transform
  if (opacity !== undefined) el.style.opacity = opacity
}

export function runSpring({ tracks, spring, reach, onDone, byFrame = false }) {
  const key = {}
  const live = tracks.filter(t => t.el)
  const lead = live[0]?.el
  const finish = () => {
    setMoving(key, false)
    onDone?.()
  }

  if (byFrame || typeof lead?.animate !== 'function' || reducedByUser()) {
    let state = { p: spring.from, v: spring.velocity || 0 }
    setMoving(key, true)
    let done = false
    let cancel = null
    const complete = () => {
      if (done) return
      done = true
      cancel?.()
      live.forEach(t => write(t, spring.to))
      finish()
    }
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
    return () => { cancel(); setMoving(key, false); return state }
  }

  let path = springPath(spring)
  if (reach) {
    const end = path.findIndex((s, i) => i > 0 && reach(s.p))
    if (end > 0) path = [...path.slice(0, end), { p: spring.to, v: 0 }]
  }
  const timing = { duration: Math.max(1, (path.length - 1) * STEP * 1000), easing: 'linear', fill: 'both' }
  const animations = live.map(t => t.el.animate(path.map(s => t.style(s.p)), timing))
  let over = false
  const end = (p) => {
    over = true
    live.forEach(t => write(t, p))
    animations.forEach(a => a.cancel())
  }
  setMoving(key, true)
  animations[0].onfinish = () => {
    if (over) return
    end(spring.to)
    finish()
  }

  return () => {
    if (over) return { p: spring.to, v: 0 }
    const state = pathAt(path, Number(animations[0].currentTime) || 0)
    end(state.p)
    setMoving(key, false)
    return state
  }
}

export function timeToReach(path, value) {
  const i = path.findIndex(s => s.p > value)
  return i < 0 ? 0 : i * STEP * 1000
}
