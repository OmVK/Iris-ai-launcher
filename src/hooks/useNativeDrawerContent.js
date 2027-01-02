import { useEffect, useRef } from 'react'
import { callDrawer, deviceScale, glyphPicture, measureHeader, measureIconBox, NativeDrawer } from '../utils/nativeDrawer'
import { toArgb } from '../utils/nativeDrawerMath'
import { measureCardGrid } from '../utils/nativeFolders'
import { measureList } from '../utils/nativeList'
import { getIconContainerStyle } from '../utils/IconShapeMask'
import { motionOn } from '../utils/motionOrigin'
import { useThemeStore } from '../stores/themeStore'
import useBadgeStore from '../stores/badgeStore'
import useIconSrc from './useIconSrc'
import useNativeFolders from './useNativeFolders'

function measureLayout(layout, sheetEl, k) {
  const origin = sheetEl.getBoundingClientRect()
  if (layout === 'CATEGORIES') return measureCardGrid(sheetEl.querySelector('[data-folder-cards]'), origin, k)
  const empty = { size: 12 * k, color: toArgb('rgba(185, 202, 203, 0.4)'), block: 176 * k }
  if (layout === 'LIST') return { ...measureList(sheetEl.querySelector('[data-list-sample]'), origin, k), empty }
  return { padLeft: Math.round(20 * k), padTop: Math.round(16 * k), padRight: Math.round(20 * k), padBottom: Math.round(80 * k), empty }
}

const rootEl = () => document.querySelector('[data-app-root]')
const isPicture = (icon) => typeof icon === 'string' && /^(data:|http|\/)/.test(icon)

export default function useNativeDrawerContent({ on, sheetRef, scrollRef, apps, layout, folders, allApps, gridColumns, showAppLabels, drawerIconSize, drawerTextSize, globalIconTheme, filterKey, onEditFolder, onAppClick, onContextMenu, setSearchQuery }) {
  const look = useThemeStore(s => `${s.themeColor}|${s.glassOpacity}|${s.glassBlur}|${s.barOpacity}|${s.darkGlassTheme}|${s.wallpaper}|${s.dpiScale}|${s.pageTransitionEffect}|${s.dynamicPalette?.primary || ''}`)
  const grouped = layout === 'CATEGORIES'
  const dots = useThemeStore(s => s.notificationDots)
  const badges = useBadgeStore(s => s.badgeCounts)
  const iconSrc = useIconSrc(globalIconTheme)
  const taps = useRef([])
  const live = useRef({})
  live.current = { apps, onAppClick, onContextMenu, setSearchQuery }

  useNativeFolders({
    on: on && grouped, sheetRef, folders, apps: allApps, look, drawerTextSize, globalIconTheme, onEdit: onEditFolder,
    onLaunch: (app, rect) => onAppClick({ preventDefault() {}, stopPropagation() {}, currentTarget: { getBoundingClientRect: () => rect } }, { ...app, _clickRect: rect }),
  })

  useEffect(() => {
    if (!on) return undefined
    const sheetEl = sheetRef.current
    const theme = String(globalIconTheme || 'DEFAULT').toUpperCase()
    const icon = Math.round(48 * (drawerIconSize / 100))
    const corner = getIconContainerStyle(theme, icon).borderRadius
    const styles = getComputedStyle(document.documentElement)
    let gridTop = -1
    let k = 0
    let width = 0
    const configure = () => {
      const scale = deviceScale(rootEl())
      if (scale !== k || window.innerWidth !== width) gridTop = -1
      k = scale
      width = window.innerWidth
      const top = Math.round((scrollRef.current.getBoundingClientRect().top - sheetEl.getBoundingClientRect().top) * k)
      if (top === gridTop) return
      gridTop = top
      callDrawer('configure', {
        unit: k, columns: gridColumns, icon, gridTop: top, labels: showAppLabels, numbers: dots === 'NUMBER', slides: motionOn(),
        picture: Math.round(icon * 0.65), textSize: 10 * (drawerTextSize / 100),
        radius: corner.endsWith('%') ? (icon * parseFloat(corner)) / 100 : parseFloat(corner),
        text: toArgb('rgb(185, 202, 203)'), accent: toArgb(`rgb(${styles.getPropertyValue('--primary-rgb')})`),
        blur: 24 * k * (Number(styles.getPropertyValue('--glass-blur')) || 0),
        ...measureIconBox(sheetEl, theme, icon),
        mode: layout, ...measureLayout(layout, sheetEl, k),
      })
    }
    let last = ''
    const copyHeader = () => {
      configure()
      const { data, taps: buttons } = measureHeader(sheetEl, k)
      taps.current = buttons
      const text = JSON.stringify(data)
      if (text === last) return
      last = text
      callDrawer('setHeader', data)
    }
    let frame = null
    let later = null
    const changed = () => {
      if (frame === null) frame = requestAnimationFrame(() => { frame = null; copyHeader() })
      clearTimeout(later)
      later = setTimeout(copyHeader, 420)
    }
    window.addEventListener('resize', changed)
    const watch = new MutationObserver(changed)
    watch.observe(sheetEl.querySelector('[data-drawer-header]'), { childList: true, subtree: true, attributes: true, characterData: true })
    document.fonts.ready.then(changed)
    const start = setTimeout(copyHeader, 60)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', changed)
      clearTimeout(later)
      clearTimeout(start)
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [on, layout, look, dots, gridColumns, showAppLabels, drawerIconSize, drawerTextSize, globalIconTheme, sheetRef, scrollRef])

  const lastFilter = useRef(filterKey)
  const lastApps = useRef('')
  useEffect(() => {
    if (!on) return
    const px = Math.round(Math.round(48 * (drawerIconSize / 100)) * 0.65 * deviceScale(rootEl()))
    const color = `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--primary-rgb')})`
    const top = lastFilter.current !== filterKey
    lastFilter.current = filterKey
    const data = {
      apps: apps.map(app => ({
        id: app.packageId,
        label: app.label,
        icon: isPicture(app.icon) ? iconSrc(app.icon) : glyphPicture(app.icon || 'rocket_launch', px, color),
        size: app.storageSize || '',
        category: app.cat || '',
        badge: dots === 'OFF' ? 0 : badges[app.packageId] || 0,
      })),
    }
    const text = JSON.stringify(data)
    if (!top && lastApps.current === text) return
    lastApps.current = text
    callDrawer('setApps', { top, ...data })
  }, [on, apps, badges, dots, iconSrc, drawerIconSize, filterKey, look])

  useEffect(() => {
    if (!on) return undefined
    const place = ({ x, y, size, width: wide }) => {
      const k = deviceScale(rootEl())
      const [left, top, width, height] = [x / k, y / k, (wide || size) / k, size / k]
      return { left, top, right: left + width, bottom: top + height, width, height }
    }
    const handle = NativeDrawer.addListener('drawer', ({ type, data }) => {
      const now = live.current
      if (type === 'tap') taps.current[data.index]?.click()
      else if (type === 'search') now.setSearchQuery(data.text)
      else if (type === 'launch' || type === 'menu') {
        const app = now.apps.find(a => a.packageId === data.id)
        if (!app) return
        const rect = place(data)
        const event = { preventDefault() {}, stopPropagation() {}, currentTarget: { getBoundingClientRect: () => rect } }
        if (type === 'launch') now.onAppClick(event, { ...app, _clickRect: rect })
        else now.onContextMenu(event, app)
      }
    })
    return () => { handle.then(h => h.remove()).catch(() => {}) }
  }, [on])
}
