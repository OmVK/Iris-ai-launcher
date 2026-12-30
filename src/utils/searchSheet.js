import { clearSurface, measureSurface, placeSurface, springSurface } from './surfaceMotion'
import { buildFrost, clearFrost } from './frostLayer'
import { setMoving, springPath, timeToReach } from './compositorSpring'
import { CENTER, exitFor } from './motionMath'
import { readGestureOrigin, readOrigin } from './motionOrigin'

let view = null
let measured = null
let origin = null
let progress = 0
let speed = 0
let stop = null
let drag = null
let readyTimer = null
let release = 0

function halt() {
  clearTimeout(readyTimer)
  if (stop) {
    const now = stop()
    progress = now.p
    speed = now.v
  }
  stop = null
}

function place(p) {
  progress = p
  speed = 0
  placeSurface(view.card, measured, p, { scrim: view.scrim })
}

function placeDrag() {
  drag.raf = 0
  if (view) place(Math.min(1, drag.px / measured.size.travel))
}

export function beginSearchDrag(from) {
  halt()
  progress = 0
  release = 0
  drag = { origin: from, px: 0, raf: 0 }
  setMoving('search-drag', true)
}

export function moveSearchDrag(px) {
  if (!drag) return
  drag.px = Math.max(0, px)
  if (!drag.raf) drag.raf = requestAnimationFrame(placeDrag)
}

export function endSearchDrag(velocity) {
  if (!drag) return
  cancelAnimationFrame(drag.raf)
  if (view) placeDrag()
  release = velocity
  drag = null
  if (view) openSearchSheet(view)
  setMoving('search-drag', false)
}

function settle(open, onDone) {
  const velocity = release ? (release * 1000) / measured.size.travel : speed
  release = 0
  if (open) {
    const wait = timeToReach(springPath({ from: progress, to: 1, velocity, stiffness: 230, damping: 22 }), 0.92)
    readyTimer = setTimeout(() => view?.onReady?.(), wait)
  }
  stop = springSurface({
    el: view.card,
    measured,
    layers: { scrim: view.scrim },
    from: progress,
    open,
    velocity: open ? velocity : Math.min(0, velocity),
    onDone: () => {
      stop = null
      speed = 0
      progress = open ? 1 : 0
      if (open) {
        clearSurface(view.card)
        view.scrim.style.opacity = ''
      } else onDone?.()
    },
  })
}

export function openSearchSheet(next) {
  const fresh = !view
  view = next
  halt()
  if (fresh) {
    buildFrost(view.scrim)
    origin = drag?.origin || readOrigin() || origin || CENTER
    measured = measureSurface(view.card, origin)
    if (!drag && !release) progress = 0
    place(progress)
  }
  if (!drag) settle(true)
}

export function closeSearchSheet(onDone) {
  if (!view) return onDone?.()
  halt()
  if (progress >= 1) {
    origin = exitFor(readGestureOrigin(), origin)
    measured = measureSurface(view.card, origin)
    place(1)
  }
  settle(false, () => {
    clearFrost(view?.scrim)
    view = null
    progress = 0
    onDone?.()
  })
}

export function dropSearchSheet() {
  halt()
  setMoving('search-drag', false)
  clearFrost(view?.scrim)
  view = null
  drag = null
  progress = 0
  speed = 0
}
