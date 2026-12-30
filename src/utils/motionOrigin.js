import { GESTURE_ORIGINS } from './motionMath'

const FRESH_MS = 900
let latest = null
let launched = null

let settings = () => ({ effect: 'NONE', speed: 300, allowed: false })

export function connectMotionSettings(read) {
  settings = read
}

export function motionOn() {
  const { effect, allowed } = settings()
  if (effect !== 'GESTURE' || !allowed) return false
  return !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
}

export function motionPace() {
  return Math.max(0.5, Math.min(2, 300 / (Number(settings().speed) || 300)))
}

export function setGestureOrigin(gesture) {
  latest = GESTURE_ORIGINS[gesture] ? { origin: GESTURE_ORIGINS[gesture], at: performance.now() } : null
}

export function readOrigin() {
  return latest && performance.now() - latest.at < FRESH_MS ? latest.origin : null
}

export function readGestureOrigin() {
  const origin = readOrigin()
  return origin && origin.kind !== 'icon' ? origin : null
}

export function trackTaps() {
  const onClick = (e) => {
    const item = e.target?.closest?.('.app-icon-item, .drawer-app-item, [data-home-key], button, [role="button"], .cursor-pointer')
    if (!item) return
    const el = item.querySelector('.glass-icon-container') || item
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect()
    if (!width || !height) return
    latest = { origin: { kind: 'icon', rect: { left, top, right, bottom, width, height } }, el, at: performance.now() }
  }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}

export function noteLaunch() {
  launched = latest?.el && readOrigin() ? latest.el : null
}

export function catchReturningApp() {
  const el = launched
  launched = null
  if (!el?.isConnected || !motionOn()) return
  const { width, top } = el.getBoundingClientRect()
  if (!width || top > window.innerHeight) return
  el.animate([
    { transform: 'scale(1.28)' },
    { transform: 'scale(0.92)', offset: 0.45 },
    { transform: 'scale(1.04)', offset: 0.75 },
    { transform: 'scale(1)' },
  ], { duration: Math.round(420 / motionPace()), easing: 'ease-out' })
}
