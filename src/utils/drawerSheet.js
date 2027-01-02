import { isMoving, runSpring, setMoving } from './compositorSpring.js'
import { SPRING_PRESETS } from './springPhysics.js'

let cancelMotion = null
let lastMoveAt = -Infinity
let opening = null
let openingGuard = null

export const HOME_UNSEEN = '0.002'

const BELOW = { kind: 'slide', x: 0, y: 1 }

export function drawerTravel(from) {
  return from?.x ? window.innerWidth || 400 : window.innerHeight || 800
}

export function isDrawerSettling() {
  return cancelMotion !== null
}

export function isDrawerMoving() {
  return isMoving() || performance.now() - lastMoveAt < 100
}

export function setDrawerTouchable(sheetEl, open) {
  const shield = sheetEl.querySelector('[data-drawer-shield]')
  if (shield) shield.style.pointerEvents = open ? 'none' : 'auto'
}

export function setHomeTouchable(mainEl, on) {
  const shield = mainEl?.querySelector?.('[data-home-shield]')
  if (shield) shield.style.pointerEvents = on ? 'none' : 'auto'
}

export function stopDrawerMotion() {
  const state = cancelMotion?.()
  cancelMotion = null
  opening = null
  return state
}

export function setOpeningGuard(guard) {
  openingGuard = guard
}

export function abandonDrawerOpening() {
  if (openingGuard?.()) return true
  if (!opening) return false
  const { sheetEl, mainEl, vh, origin } = opening
  const { p, v } = stopDrawerMotion()
  settleDrawerSheet(sheetEl, mainEl, { open: false, from: p, velocity: Math.max(420, v), vh, origin })
  return true
}

function sheetStyle(y, vh, from, sheetEl) {
  const p = 1 - Math.max(0, Math.min(vh, y)) / vh
  if (from.kind === 'zoom') {
    const s = (from.from + (1 - from.from) * p).toFixed(4)
    return { transform: `scale3d(${s}, ${s}, 1)`, opacity: Math.min(1, p * 1.6).toFixed(3) }
  }
  const size = (from.x ? sheetEl.offsetWidth : sheetEl.offsetHeight) || vh
  const left = (1 - p) * size
  return {
    transform: `translate3d(${(from.x * left).toFixed(2)}px, ${(from.y * left).toFixed(2)}px, 0) scale3d(${(0.9 + p * 0.1).toFixed(4)}, ${(0.92 + p * 0.08).toFixed(4)}, 1)`,
    opacity: '1',
  }
}

function homeStyle(y, vh) {
  const p = 1 - Math.max(0, Math.min(vh, y)) / vh
  const s = (1 - p * 0.06).toFixed(4)
  return { transform: `scale3d(${s}, ${s}, 1)`, opacity: Math.max(HOME_UNSEEN, 1 - p).toFixed(3) }
}

function sheetOrigin(from) {
  if (from.kind === 'zoom') return 'center'
  if (from.x) return from.x > 0 ? 'center right' : 'center left'
  return from.y > 0 ? 'bottom center' : 'top center'
}

export function positionDrawerSheet(sheetEl, mainEl, y, vh, from = BELOW) {
  lastMoveAt = performance.now()
  sheetEl.style.transition = 'none'
  sheetEl.style.transformOrigin = sheetOrigin(from)
  Object.assign(sheetEl.style, sheetStyle(y, vh, from, sheetEl))
  if (mainEl) {
    mainEl.style.transition = 'none'
    Object.assign(mainEl.style, homeStyle(y, vh))
  }
}

export function fadeHome(mainEl, p) {
  lastMoveAt = performance.now()
  Object.assign(mainEl.style, homeStyle(1 - p, 1))
}

export function setDrawerDragging(on) {
  setMoving('drawer-drag', on)
}

export function restDrawerSheet(sheetEl, mainEl, open, parked = false) {
  sheetEl.style.transform = open && !parked ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)'
  sheetEl.style.transformOrigin = ''
  sheetEl.style.opacity = ''
  if (mainEl) {
    mainEl.style.transform = ''
    mainEl.style.opacity = open ? HOME_UNSEEN : '1'
  }
}

export function settleDrawerSheet(sheetEl, mainEl, { open, from, velocity = 0, vh, origin = BELOW, onRest }) {
  stopDrawerMotion()
  const target = String(open)
  sheetEl.dataset.drawerOpen = target
  setDrawerTouchable(sheetEl, open)
  setHomeTouchable(mainEl, !open)

  positionDrawerSheet(sheetEl, mainEl, from, vh, origin)
  const finish = () => {
    cancelMotion = null
    opening = null
    restDrawerSheet(sheetEl, mainEl, open)
    onRest?.()
  }
  if (open ? from <= 0 : from >= vh) return finish()
  if (open && onRest) opening = { sheetEl, mainEl, vh, origin }
  cancelMotion = runSpring({
    tracks: [
      { el: sheetEl, style: (y) => sheetStyle(y, vh, origin, sheetEl) },
      { el: mainEl, style: (y) => homeStyle(y, vh) },
    ],
    spring: { from, to: open ? 0 : vh, velocity, ...SPRING_PRESETS.genie, precision: 0.4, velocityPrecision: 1.5 },
    reach: (y) => (open ? y <= 0 : y >= vh),
    onDone: finish,
  })
}
