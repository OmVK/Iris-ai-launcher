export const SPRING_PRESETS = {
  snappy: { stiffness: 340, damping: 26, mass: 1 },
  liquid: { stiffness: 220, damping: 18, mass: 1 },
  bouncy: { stiffness: 290, damping: 15, mass: 1 },
  sheet: { stiffness: 310, damping: 28, mass: 1 },
  genie: { stiffness: 260, damping: 22, mass: 0.92 },
  dockBounce: { stiffness: 380, damping: 19, mass: 0.85 },
  morph: { stiffness: 280, damping: 24, mass: 1, precision: 0.002, velocityPrecision: 0.01 },
  rubberBand: { stiffness: 260, damping: 22, mass: 1 },
}

function isUserReducedMotionEnabled() {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('iris_reduce_motion') === 'true'
  } catch {
    return false
  }
}

export function animateSpring({
  from,
  to,
  velocity = 0,
  stiffness = 280,
  damping = 24,
  mass = 1,
  precision = 0.4,
  velocityPrecision = 1.5,
  onUpdate,
  onComplete,
}) {
  if (isUserReducedMotionEnabled()) {
    if (onUpdate) onUpdate(to, 0)
    if (onComplete) onComplete()
    return () => {}
  }

  let pos = from
  let vel = velocity
  let rafId = null
  let lastTs = 0
  let cancelled = false

  const stepSize = 1 / 240

  const tick = (ts) => {
    if (cancelled) return
    const dt = lastTs === 0 ? 1 / 120 : Math.min(0.032, Math.max(0.001, (ts - lastTs) / 1000))
    lastTs = ts

    let rem = dt
    while (rem > 0) {
      const h = Math.min(stepSize, rem)
      rem -= h
      const acc = (-stiffness * (pos - to) - damping * vel) / mass
      vel += acc * h
      pos += vel * h
    }

    if (onUpdate) onUpdate(pos, vel)

    if (Math.abs(pos - to) < precision && Math.abs(vel) < velocityPrecision) {
      if (onUpdate) onUpdate(to, 0)
      if (onComplete) onComplete()
      return
    }
    rafId = requestAnimationFrame(tick)
  }

  rafId = requestAnimationFrame(tick)

  return () => {
    cancelled = true
    if (rafId !== null) cancelAnimationFrame(rafId)
  }
}

export function rubberBandDamp(delta, dimension = 300, coeff = 0.42) {
  const abs = Math.abs(delta)
  const sign = delta < 0 ? -1 : 1
  return sign * ((abs * dimension * coeff) / (dimension + coeff * abs))
}
