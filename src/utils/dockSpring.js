const STEP = 1 / 240
const SAMPLE_MS = 1000 / 120
const MAX_SAMPLES = 300
const DIM = { k: 215, c: 13.2 }
const SCALE = { k: 240, c: 13.8 }
const AXES = [
  ['w', 'vw', 'targetW', DIM],
  ['h', 'vh', 'targetH', DIM],
  ['r', 'vr', 'targetR', DIM],
  ['sx', 'vsx', null, SCALE],
  ['sy', 'vsy', null, SCALE],
  ['ty', 'vty', null, SCALE],
]
const KEYS = AXES.flatMap(([value, speed]) => [value, speed])

const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const restOf = (s, value, target) => (target ? s[target] : value === 'ty' ? 0 : 1)

function step(s, h) {
  for (const [value, speed, target, { k, c }] of AXES) {
    s[speed] += (-k * (s[value] - restOf(s, value, target)) - c * s[speed]) * h
    s[value] += s[speed] * h
  }
}

function settled(s) {
  return Math.abs(s.w - s.targetW) < 0.2 && Math.abs(s.h - s.targetH) < 0.2 && Math.abs(s.r - s.targetR) < 0.2 &&
    Math.abs(s.sx - 1) < 0.002 && Math.abs(s.sy - 1) < 0.002 && Math.abs(s.ty) < 0.15 &&
    Math.abs(s.vw) < 0.8 && Math.abs(s.vh) < 0.8 && Math.abs(s.vsx) < 0.01 && Math.abs(s.vsy) < 0.01 && Math.abs(s.vty) < 0.5
}

function rest(s) {
  AXES.forEach(([value, speed, target]) => {
    s[value] = restOf(s, value, target)
    s[speed] = 0
  })
}

export function dockPath(state) {
  const s = { ...state }
  const path = [{ ...s }]
  while (path.length < MAX_SAMPLES && !settled(s)) {
    step(s, STEP)
    step(s, STEP)
    path.push({ ...s })
  }
  rest(s)
  path.push(s)
  return path
}

export function dockStyles(s, full) {
  const sx = (Math.max(96, s.w) / full.width) * clamp(s.sx, 0.82, 1.22)
  const height = Math.max(24, s.h)
  const sy = (height / full.height) * clamp(s.sy, 0.82, 1.25)
  const progress = clamp((height - full.compact) / Math.max(1, full.height - full.compact), 0, 1)
  const small = (0.92 + (1 - progress) * 0.08).toFixed(3)
  const large = (0.92 + progress * 0.08).toFixed(3)
  return {
    pill: { transform: `translate3d(0, ${s.ty.toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)` },
    corner: { borderRadius: `${Math.max(12, s.r).toFixed(2)}px` },
    compact: { opacity: clamp(1 - progress * 1.45, 0, 1).toFixed(3), transform: `scale3d(${small}, ${small}, 1)` },
    expanded: { opacity: clamp((progress - 0.15) / 0.85, 0, 1).toFixed(3), transform: `scale3d(${large}, ${large}, 1)` },
  }
}

export function pickUpDock(s) {
  const run = s.run
  if (!run) return
  s.run = null
  const at = (Number(run.animations[0]?.currentTime) || 0) / SAMPLE_MS
  const now = run.path[Math.min(run.path.length - 1, Math.round(at))]
  KEYS.forEach((key) => { s[key] = now[key] })
  run.stop = () => run.animations.forEach(a => a.cancel())
  s.previous = run
}

export function playDock(s, layers, full) {
  const path = dockPath(s)
  const frames = path.map(state => dockStyles(state, full))
  const last = frames[frames.length - 1]
  const resize = Math.abs(s.w - s.targetW) > 0.2 || Math.abs(s.h - s.targetH) > 0.2 || Math.abs(s.r - s.targetR) > 0.2
  const timing = { duration: (path.length - 1) * SAMPLE_MS, easing: 'linear' }
  const parts = [['pill', layers.pill]]
  if (resize) parts.push(['corner', layers.pill], ['compact', layers.compact], ['expanded', layers.expanded])
  const animations = []
  parts.forEach(([name, el]) => {
    if (!el) return
    Object.assign(el.style, last[name])
    if (typeof el.animate === 'function') animations.push(el.animate(frames.map(f => f[name]), timing))
  })
  s.previous?.stop()
  s.previous = null
  rest(s)
  const run = { path, animations }
  s.run = animations.length ? run : null
  if (s.run) animations[0].onfinish = () => { if (s.run === run) s.run = null }
}

export function stopDock(s) {
  s.run?.animations.forEach(a => a.cancel())
  s.run = null
}
