import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { clearSurface, measureSurface, placeSurface, springSurface } from '../utils/surfaceMotion'
import { catchReturningApp, motionOn, readGestureOrigin, readOrigin, trackTaps } from '../utils/motionOrigin'
import { CENTER, exitFor } from '../utils/motionMath'

const layerOf = (page) => (page === 'drawer' ? 'home' : page)

export default function usePageMotion({ activePage, mainRef, isAppActive }) {
  const [view, setView] = useState({ shown: activePage, leaving: null })
  const moving = useRef({ page: null, p: 0, v: 0, stop: null, measured: null })
  const openedFrom = useRef({})
  const previous = useRef(activePage)

  if (view.shown !== activePage) {
    const { shown } = view
    const between = shown !== 'drawer' && activePage !== 'drawer'
    const leaves = between && layerOf(shown) !== layerOf(activePage) && motionOn()
    setView({ shown: activePage, leaving: leaves ? layerOf(shown) : null })
  }
  const { leaving } = view

  const finish = useCallback(() => setView(v => (v.leaving === null ? v : { ...v, leaving: null })), [])

  useEffect(() => trackTaps(), [])

  useEffect(() => {
    if (isAppActive) catchReturningApp()
  }, [isAppActive])

  useLayoutEffect(() => {
    const from = layerOf(previous.current)
    const to = layerOf(activePage)
    const viaDrawer = previous.current === 'drawer' || activePage === 'drawer'
    previous.current = activePage
    const main = mainRef.current
    if (from === to || !main) return

    const m = moving.current
    const find = (page) => main.querySelector(`[data-page="${page}"]`)
    if (m.stop) m.stop()
    m.stop = null
    const reset = () => {
      main.querySelectorAll('[data-page]').forEach(clearSurface)
      m.stop = null
      m.page = null
      m.v = 0
    }

    const closing = to === 'home'
    const page = closing ? from : to
    const el = find(page)
    if (!motionOn() || !el || (closing && viaDrawer)) {
      reset()
      finish()
      return
    }

    const resumed = m.page === page
    if (!resumed) {
      main.querySelectorAll('[data-page]').forEach(clearSurface)
      const origin = closing ? exitFor(readGestureOrigin(), openedFrom.current[page]) : readOrigin() || CENTER
      if (!closing) openedFrom.current[page] = origin
      m.page = page
      m.p = closing ? 1 : 0
      m.v = 0
      m.measured = measureSurface(el, origin)
    }
    const under = viaDrawer ? null : find(closing ? 'home' : from)
    placeSurface(el, m.measured, m.p, { under })
    m.stop = springSurface({
      from: m.p,
      open: !closing,
      velocity: m.v,
      onUpdate: (p, v) => {
        m.p = p
        m.v = v
        placeSurface(el, m.measured, p, { under })
      },
      onDone: () => {
        m.stop = null
        m.v = 0
        if (!closing) {
          clearSurface(el)
          m.page = null
        }
        finish()
      },
    })
  }, [activePage, mainRef, finish])

  useLayoutEffect(() => {
    const m = moving.current
    if (leaving !== null || m.stop || !mainRef.current) return
    mainRef.current.querySelectorAll('[data-page]').forEach(clearSurface)
    m.page = null
  }, [leaving, activePage, mainRef])

  useEffect(() => {
    const m = moving.current
    return () => { if (m.stop) m.stop() }
  }, [])

  return leaving
}
