import { animateSpring, SPRING_PRESETS } from './springPhysics.js'

let cancelMotion = null
let lastMoveAt = -Infinity

const BELOW = { kind: 'slide', x: 0, y: 1 }

export function markMoving() {
  lastMoveAt = performance.now()
}

export function drawerTravel(from) {
  return from?.x ? window.innerWidth || 400 : window.innerHeight || 800
}

export function isDrawerSettling() {
  return cancelMotion !== null
}

export function isDrawerMoving() {
  return performance.now() - lastMoveAt < 100
}

export function setDrawerTouchable(sheetEl, open) {
  const shield = sheetEl.querySelector('[data-drawer-shield]')
  if (shield) shield.style.pointerEvents = open ? 'none' : 'auto'
}

export function stopDrawerMotion() {
  if (cancelMotion) cancelMotion()
  cancelMotion = null
}

export function positionDrawerSheet(sheetEl, mainEl, y, vh, from = BELOW) {
  const top = Math.max(0, Math.min(vh, y))
  const p = 1 - top / vh
  markMoving()
  sheetEl.style.transition = 'none'
  if (from.kind === 'zoom') {
    const s = (from.from + (1 - from.from) * p).toFixed(4)
    sheetEl.style.transformOrigin = 'center'
    sheetEl.style.transform = `scale3d(${s}, ${s}, 1)`
    sheetEl.style.opacity = Math.min(1, p * 1.6).toFixed(3)
  } else {
    const left = (1 - p) * 100
    sheetEl.style.transformOrigin = from.x ? (from.x > 0 ? 'center right' : 'center left') : (from.y > 0 ? 'bottom center' : 'top center')
    sheetEl.style.transform = `translate3d(${from.x ? `${(from.x * left).toFixed(3)}%` : 0}, ${from.y ? `${(from.y * left).toFixed(3)}%` : 0}, 0) scale3d(${(0.9 + p * 0.1).toFixed(4)}, ${(0.92 + p * 0.08).toFixed(4)}, 1)`
    sheetEl.style.opacity = ''
  }
  if (mainEl) {
    const s = (1 - p * 0.06).toFixed(4)
    mainEl.style.transition = 'none'
    mainEl.style.transform = `scale3d(${s}, ${s}, 1)`
    mainEl.style.opacity = (1 - p).toFixed(3)
  }
}

export function restDrawerSheet(sheetEl, mainEl, open) {
  sheetEl.style.transform = open ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)'
  sheetEl.style.transformOrigin = ''
  sheetEl.style.opacity = ''
  if (mainEl) {
    mainEl.style.transform = ''
    mainEl.style.opacity = open ? '0' : '1'
  }
}

export function settleDrawerSheet(sheetEl, mainEl, { open, from, velocity = 0, vh, origin = BELOW }) {
  stopDrawerMotion()
  const target = String(open)
  sheetEl.dataset.drawerOpen = target
  setDrawerTouchable(sheetEl, open)
  if (mainEl) mainEl.style.pointerEvents = open ? 'none' : 'auto'

  let finished = false
  let stop = null
  const finish = () => {
    if (finished) return
    finished = true
    if (stop) stop()
    cancelMotion = null
    restDrawerSheet(sheetEl, mainEl, open)
  }
  stop = animateSpring({
    from,
    to: open ? 0 : vh,
    velocity,
    ...SPRING_PRESETS.genie,
    onUpdate: (y) => {
      positionDrawerSheet(sheetEl, mainEl, y, vh, origin)
      if (open ? y <= 0 : y >= vh) finish()
    },
    onComplete: finish,
  })
  if (!finished) cancelMotion = stop
}
