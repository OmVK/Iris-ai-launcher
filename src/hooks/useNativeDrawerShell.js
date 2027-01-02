import { useEffect, useLayoutEffect, useRef } from 'react'
import { fadeHome, restDrawerSheet, setHomeTouchable, setOpeningGuard } from '../utils/drawerSheet'
import { motionOn, readGestureOrigin } from '../utils/motionOrigin'
import { loadGestureMap, GESTURE_MAP_EVENT } from '../utils/gestureMap'
import { abandonNativeOpening, callDrawer, deviceScale, giveUpNativeDrawer, nativeDrawerSession, NativeDrawer, setNativeDrawerSession } from '../utils/nativeDrawer'
import { barBox, drawerSwipes } from '../utils/nativeDrawerMath'
import { useThemeStore } from '../stores/themeStore'
import { useAppStore } from '../stores/appStore'

const BARS = '.top-glass, .dock-glass'
const OPENINGS = '[data-folder-window] .folder-sheet, [data-app-menu], [data-drawer-toast]'
const SETTLE_MS = 700

function readBars() {
  const k = deviceScale(document.querySelector('[data-app-root]'))
  const bars = [...document.querySelectorAll(BARS)].map(el => {
    const css = getComputedStyle(el)
    return barBox({ rect: el.getBoundingClientRect(), radius: parseFloat(css.borderTopLeftRadius) || 0, naturalHeight: el.offsetHeight, fill: css.backgroundColor }, k)
  })
  for (const el of document.querySelectorAll(OPENINGS)) {
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
    bars.push({ ...barBox({ rect: el.getBoundingClientRect(), radius, naturalHeight: 0, fill: 'rgb(0, 0, 0)' }, k), clear: 0 })
  }
  return bars.filter(b => b.right - b.left > 2 && b.bottom - b.top > 2)
}

function watchBars() {
  let until = 0
  let frame = null
  let last = ''
  const look = () => {
    const bars = readBars()
    const text = JSON.stringify(bars)
    if (text !== last) {
      last = text
      callDrawer('setBars', { bars })
    }
    frame = performance.now() < until ? requestAnimationFrame(look) : null
  }
  const wake = () => {
    until = performance.now() + SETTLE_MS
    if (frame === null) frame = requestAnimationFrame(look)
  }
  const styles = new MutationObserver(wake)
  document.querySelectorAll(BARS).forEach(el => styles.observe(el, { attributes: true, attributeFilter: ['class', 'style'] }))
  window.addEventListener('resize', wake)
  wake()
  return {
    wake,
    stop: () => {
      styles.disconnect()
      window.removeEventListener('resize', wake)
      if (frame !== null) cancelAnimationFrame(frame)
    },
  }
}

export default function useNativeDrawerShell({ on, activePage, setActivePage, covered, isAppActive, drawerSheetRef, mainRef }) {
  const live = useRef({})
  live.current = { activePage, setActivePage, covered, isAppActive }
  const arrange = useRef(null)
  const wasOn = useRef(false)

  useLayoutEffect(() => {
    setNativeDrawerSession({ on, busy: false, closeAsked: false })
    if (!on) return undefined
    const mainEl = mainRef.current
    const sheetEl = drawerSheetRef.current
    callDrawer('enable', { on: true }).then(answer => { if (!answer) giveUpNativeDrawer() })
    setOpeningGuard(abandonNativeOpening)
    window.__irisDrawerMoved = (p) => fadeHome(mainEl, p)

    const bars = watchBars()
    arrange.current = () => {
      const { activePage: page, covered: hidden, isAppActive: active } = live.current
      const overlays = [...document.body.children].filter(el => el.matches('.fixed.inset-0'))
      const menuOnly = overlays.length > 0 && overlays.every(el => el.querySelector('[data-app-menu]'))
      const editing = !!document.querySelector('[data-folder-window]')
      callDrawer('overlays', { covered: hidden || (overlays.length > 0 && !menuOnly), passThrough: menuOnly || editing, dimmed: editing })
      const { homePages } = useThemeStore.getState()
      const pages = Array.isArray(homePages) ? homePages.length : Number(homePages) || 1
      const swipes = drawerSwipes(loadGestureMap(), { matching: motionOn(), pages })
      callDrawer('arm', { on: page === 'home' && active && !hidden && overlays.length === 0 && swipes.length > 0, swipes: swipes.join(' ') })
      bars.wake()
    }
    const overlayWatch = new MutationObserver(() => arrange.current())
    overlayWatch.observe(document.body, { childList: true })
    overlayWatch.observe(document.querySelector('[data-app-root]'), { childList: true })
    const onMap = () => arrange.current()
    window.addEventListener(GESTURE_MAP_EVENT, onMap)
    arrange.current()

    const events = {
      moving: () => {
        setNativeDrawerSession({ busy: true })
        setHomeTouchable(mainEl, false)
      },
      follow: () => {
        setNativeDrawerSession({ closeAsked: false })
        events.moving()
      },
      closing: () => {
        sheetEl.dataset.drawerOpen = 'false'
        if (useAppStore.getState().activePage === 'drawer') live.current.setActivePage('home')
      },
      opened: () => {
        setNativeDrawerSession({ busy: false })
        restDrawerSheet(sheetEl, mainEl, true, true)
        if (nativeDrawerSession().closeAsked || useAppStore.getState().activePage !== 'home') return
        sheetEl.dataset.drawerOpen = 'true'
        live.current.setActivePage('drawer')
      },
      closed: () => {
        setNativeDrawerSession({ busy: false, closeAsked: false })
        sheetEl.dataset.drawerOpen = 'false'
        restDrawerSheet(sheetEl, mainEl, false)
        setHomeTouchable(mainEl, true)
      },
      failed: giveUpNativeDrawer,
      touch: () => document.dispatchEvent(new Event('mousedown')),
    }
    const handle = NativeDrawer.addListener('drawer', ({ type }) => events[type]?.())
    return () => {
      handle.then(h => h.remove()).catch(() => {})
      overlayWatch.disconnect()
      window.removeEventListener(GESTURE_MAP_EVENT, onMap)
      bars.stop()
      arrange.current = null
      delete window.__irisDrawerMoved
      setOpeningGuard(null)
      callDrawer('enable', { on: false })
    }
  }, [on, drawerSheetRef, mainRef])

  const lastPage = useRef(activePage)
  useLayoutEffect(() => {
    const closing = on && lastPage.current === 'drawer' && activePage === 'home'
    lastPage.current = activePage
    if (!closing) return undefined
    const root = document.documentElement
    root.classList.add('drawer-travels')
    const timer = setTimeout(() => root.classList.remove('drawer-travels'), 600)
    return () => {
      clearTimeout(timer)
      root.classList.remove('drawer-travels')
    }
  }, [on, activePage])

  useEffect(() => { arrange.current?.() }, [on, activePage, covered, isAppActive])

  useEffect(() => {
    const sheetEl = drawerSheetRef.current
    const mainEl = mainRef.current
    const open = activePage === 'drawer'
    const switched = wasOn.current !== on
    wasOn.current = on
    if (!sheetEl) return
    if (!on) {
      if (switched) {
        sheetEl.style.transition = 'none'
        restDrawerSheet(sheetEl, mainEl, open)
      }
      return
    }
    sheetEl.style.transition = 'none'
    if (mainEl) mainEl.style.transition = 'none'
    if (switched) restDrawerSheet(sheetEl, mainEl, open, true)
    if (!switched && sheetEl.dataset.drawerOpen === String(open)) return
    sheetEl.dataset.drawerOpen = String(open)
    const origin = (open && readGestureOrigin()) || { kind: 'slide', x: 0, y: 1 }
    callDrawer('settle', { open, x: origin.x || 0, y: origin.y || 0, zoom: origin.kind === 'zoom' ? origin.from : 0, instant: switched })
  }, [on, activePage, drawerSheetRef, mainRef])
}
