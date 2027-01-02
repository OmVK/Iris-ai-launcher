import { useCallback, useLayoutEffect, useRef } from 'react'
import { clearSurface, measureSurface, placeSurface, springSurface } from '../utils/surfaceMotion'
import { motionOn, readOrigin } from '../utils/motionOrigin'
import { CENTER } from '../utils/motionMath'
import { tapThrough } from '../utils/tapThrough'

export default function useSurfaceMotion(still = false) {
  const ref = useRef(null)
  const scrimRef = useRef(null)
  const state = useRef({ p: 1, v: 0, stop: null, origin: null, measured: null, closing: false })

  const run = useCallback((open, done) => {
    const s = state.current
    if (s.stop) {
      const now = s.stop()
      s.p = now.p
      s.v = now.v
    }
    s.stop = springSurface({
      el: ref.current,
      measured: s.measured,
      layers: { scrim: scrimRef.current },
      from: s.p,
      open,
      velocity: s.v,
      onDone: () => {
        s.stop = null
        s.p = open ? 1 : 0
        s.v = 0
        if (open) clearSurface(ref.current)
        done?.()
      },
    })
  }, [])

  useLayoutEffect(() => {
    const s = state.current
    s.origin = readOrigin() || CENTER
    s.closing = false
    if (still || !motionOn() || !ref.current) return undefined
    s.p = 0
    s.measured = measureSurface(ref.current, s.origin)
    placeSurface(ref.current, s.measured, 0, { scrim: scrimRef.current })
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!s.closing) run(true)
      })
    })
    return () => {
      cancelAnimationFrame(frame)
      if (s.stop) s.stop()
      s.release?.()
    }
  }, [run, still])

  const close = useCallback((done) => {
    const s = state.current
    if (s.closing) return
    if (still || !motionOn() || !ref.current) return done()
    s.closing = true
    s.release = tapThrough(ref.current.parentElement)
    if (!s.stop) {
      s.p = 1
      s.measured = measureSurface(ref.current, s.origin)
    }
    run(false, done)
  }, [run, still])

  return { ref, scrimRef, close }
}
