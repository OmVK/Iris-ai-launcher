import { useEffect, useMemo, useRef } from 'react'
import { callDrawer, deviceScale, glyphPicture, NativeDrawer } from '../utils/nativeDrawer'
import { measureCard, measureFolderWindow } from '../utils/nativeFolders'
import { registerOpenPicker } from '../utils/openPicker'
import { useThemeStore } from '../stores/themeStore'
import useIconSrc from './useIconSrc'

const isPicture = (icon) => typeof icon === 'string' && /^(data:|http|\/)/.test(icon)
export const NEW_FOLDER = 'create'

export default function useNativeFolders({ on, sheetRef, folders, apps, look, drawerTextSize, globalIconTheme, onLaunch, onEdit }) {
  const iconSrc = useIconSrc(globalIconTheme)
  const pace = useThemeStore(s => s.pageTransitionSpeed)
  const byId = useMemo(() => (on ? new Map(apps.map(app => [app.packageId, app])) : null), [on, apps])
  const live = useRef({})
  live.current = { byId, folders, onLaunch, onEdit }

  useEffect(() => {
    if (!on) return undefined
    let last = ''
    const send = () => {
      const root = sheetRef.current
      const sample = root?.querySelector('[data-folder-sample]')
      const grid = root?.querySelector('[data-folder-cards]')
      if (!sample || !grid) return
      const k = deviceScale(document.querySelector('[data-app-root]'))
      const style = measureFolderWindow(sample, k)
      const shown = [...folders, { id: NEW_FOLDER, name: 'New Folder', apps: [] }]
      const list = Array.from(grid.children).map((el, i) => ({
        id: shown[i].id,
        name: shown[i].name,
        fixed: !!shown[i].isIrisFolder,
        card: { ...measureCard(el, k), label: i < folders.length ? shown[i].name : 'Create folder' },
        apps: shown[i].apps.map(id => byId.get(id)).filter(Boolean).map(app => ({
          id: app.packageId,
          label: app.label,
          icon: isPicture(app.icon) ? iconSrc(app.icon) : glyphPicture(app.icon || 'rocket_launch', Math.round(style.picture), 'rgba(255, 255, 255, 0.8)'),
        })),
      }))
      const data = { folders: list, style }
      const text = JSON.stringify(data)
      if (text === last) return
      last = text
      callDrawer('setFolders', data)
    }
    send()
    const later = setTimeout(send, 420)
    document.fonts.ready.then(send)
    window.addEventListener('resize', send)
    return () => {
      clearTimeout(later)
      window.removeEventListener('resize', send)
    }
  }, [on, folders, byId, iconSrc, look, pace, drawerTextSize, globalIconTheme, sheetRef])

  useEffect(() => {
    if (!on) return undefined
    let release = null
    const forget = () => {
      release?.()
      release = null
    }
    const events = {
      folderOpened: () => {
        forget()
        release = registerOpenPicker(() => callDrawer('closeFolder'))
      },
      folderClosed: forget,
      folderEdit: ({ id }) => {
        callDrawer('closeFolder', { instant: true })
        live.current.onEdit(id === NEW_FOLDER ? null : live.current.folders.find(f => f.id === id))
      },
      folderLaunch: ({ id, x, y, size }) => {
        const app = live.current.byId.get(id)
        if (!app) return
        const k = deviceScale(document.querySelector('[data-app-root]'))
        const [left, top, width] = [x / k, y / k, size / k]
        live.current.onLaunch(app, { left, top, right: left + width, bottom: top + width, width, height: width })
        callDrawer('closeFolder', { instant: true })
      },
    }
    const handle = NativeDrawer.addListener('drawer', ({ type, data }) => events[type]?.(data))
    return () => {
      handle.then(h => h.remove()).catch(() => {})
      forget()
    }
  }, [on])
}
