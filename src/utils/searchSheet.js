import { clearSurface, measureSurface, placeSurface, springSurface } from './surfaceMotion'
import { CENTER, exitFor } from './motionMath'
import { readGestureOrigin, readOrigin } from './motionOrigin'

let view = null
let measured = null
let origin = null
let progress = 0
let speed = 0
let stop = null
let drag = null
let release = 0

function halt() {
  if (stop) stop()
  stop = null
}

function place(p, v = 0) {
  progress = p
  speed = v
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
}

function settle(open, onDone) {
  let ready = !open
  const velocity = release ? (release * 1000) / measured.size.travel : speed
  release = 0
  stop = springSurface({
    from: progress,
    open,
    velocity: open ? velocity : Math.min(0, velocity),
    onUpdate: (p, v) => {
      place(p, v)
      if (!ready && p > 0.92) { ready = true; view.onReady?.() }
    },
    onDone: () => {
      stop = null
      speed = 0
      if (open) {
        clearSurface(view.card)
        view.scrim.style.opacity = ''
        if (!ready) view.onReady?.()
      } else onDone?.()
    },
  })
}

export function openSearchSheet(next) {
  const fresh = !view
  view = next
  halt()
  if (fresh) {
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
    view = null
    progress = 0
    onDone?.()
  })
}

export function dropSearchSheet() {
  halt()
  view = null
  drag = null
  progress = 0
  speed = 0
}
