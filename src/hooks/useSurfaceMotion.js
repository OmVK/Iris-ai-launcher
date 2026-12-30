import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { clearSurface, measureSurface, placeSurface, springSurface } from '../utils/surfaceMotion'
import { motionOn, readOrigin } from '../utils/motionOrigin'
import { CENTER } from '../utils/motionMath'

export default function useSurfaceMotion({ gesturesOnly = false } = {}) {
  const ref = useRef(null)
  const scrimRef = useRef(null)
  const state = useRef({ p: 1, v: 0, stop: null, origin: null, measured: null, closing: false })

  const run = useCallback((open, done) => {
    const s = state.current
    if (s.stop) s.stop()
    s.stop = springSurface({
      from: s.p,
      open,
      velocity: s.v,
      onUpdate: (p, v) => {
        s.p = p
        s.v = v
        if (ref.current) placeSurface(ref.current, s.measured, p, { scrim: scrimRef.current })
      },
      onDone: () => {
        s.stop = null
        s.v = 0
        if (open) clearSurface(ref.current)
        done?.()
      },
    })
  }, [])

  useLayoutEffect(() => {
    const s = state.current
    const from = readOrigin()
    s.origin = gesturesOnly && from?.kind === 'icon' ? CENTER : from || CENTER
    s.closing = false
    if (!motionOn() || !ref.current) return undefined
    s.p = 0
    s.measured = measureSurface(ref.current, s.origin)
    placeSurface(ref.current, s.measured, 0, { scrim: scrimRef.current })
    run(true)
    return () => { if (s.stop) s.stop() }
  }, [run, gesturesOnly])

  useEffect(() => {
    const s = state.current
    return () => { if (s.stop) s.stop() }
  }, [])

  const close = useCallback((done) => {
    const s = state.current
    if (s.closing) return
    if (!motionOn() || !ref.current) return done()
    s.closing = true
    if (!s.stop) {
      s.p = 1
      s.measured = measureSurface(ref.current, s.origin)
    }
    run(false, done)
  }, [run])

  return { ref, scrimRef, close }
}
