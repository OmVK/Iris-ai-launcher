import { useState, useEffect, useCallback, useRef } from 'react'
import { uninstallApp, openAppSettings } from '../components/LauncherPlugin'
import { setContextMenuOpen } from './useAppGestures'
import HapticFeedback from '../utils/HapticFeedback'
import { lockMessage } from '../utils/lockMessage'
import { hasVaultPin } from '../utils/vaultPin'

export function useAppContextMenu({ setInstalledApps: _setInstalledApps, onToggleAppLock }) {
  const [activeContextMenu, setActiveContextMenu] = useState(null)
  const [toastText, setToastText] = useState('')
  const [appDialog, setAppDialog] = useState(null)
  const lockingRef = useRef(false)

  useEffect(() => {
    setContextMenuOpen(!!activeContextMenu)
  }, [activeContextMenu])

  useEffect(() => {
    if (toastText) {
      const t = setTimeout(() => setToastText(''), toastText.length > 50 ? 5000 : 2200)
      return () => clearTimeout(t)
    }
  }, [toastText])

  const handleContextMenu = useCallback((e, app, folderId = null) => {
    e.preventDefault?.()
    e.stopPropagation?.()
    if (!app?.packageId) return

    let posX = 100
    let posY = 100

    const targetEl = e.currentTarget || e.target?.closest?.('.drawer-app-item') || e.target?.closest?.('.app-icon-item') || e.target

    if (targetEl && targetEl.getBoundingClientRect) {
      const rect = targetEl.getBoundingClientRect()
      const menuWidth = 192
      const menuHeight = 260

      // Calculate X: align beside the app icon if room, otherwise align to left/center
      if (rect.right + menuWidth <= window.innerWidth - 10) {
        posX = rect.right + 6
      } else if (rect.left - menuWidth >= 10) {
        posX = rect.left - menuWidth - 6
      } else {
        posX = Math.max(10, Math.min(rect.left, window.innerWidth - menuWidth - 10))
      }

      // Calculate Y: align vertically with the icon, keeping within viewport
      if (rect.top + menuHeight <= window.innerHeight - 20) {
        posY = Math.max(10, rect.top)
      } else {
        posY = Math.max(10, Math.min(rect.bottom - menuHeight, window.innerHeight - menuHeight - 10))
      }
    } else {
      const touch = e.touches?.[0] || e.changedTouches?.[0] || e
      const clientX = e.clientX ?? touch?.clientX ?? (window.innerWidth / 2 - 90)
      const clientY = e.clientY ?? touch?.clientY ?? (window.innerHeight / 2 - 105)
      posX = Math.max(10, Math.min(clientX, window.innerWidth - 190))
      posY = Math.max(10, Math.min(clientY, window.innerHeight - 220))
    }

    setActiveContextMenu({
      app,
      folderId,
      x: Math.round(posX),
      y: Math.round(posY)
    })
    HapticFeedback.medium()
  }, [])

  const handleRename = (app) => {
    setActiveContextMenu(null)
    setAppDialog({ type: 'rename', app })
  }

  const handleAddToFolder = (app) => {
    setActiveContextMenu(null)
    setAppDialog({ type: 'folder', app })
  }

  const handleShortcutError = () => setToastText('THIS SHORTCUT IS NOT AVAILABLE')

  const handleLockApp = (app) => {
    if (lockingRef.current) return
    lockingRef.current = true
    if (onToggleAppLock) {
      const added = onToggleAppLock(app.packageId)
      setToastText(lockMessage(app.label || app.packageId, { added, hasPin: hasVaultPin() }))
    }
    setTimeout(() => {
      lockingRef.current = false
      setActiveContextMenu(null)
    }, 250)
  }

  const handleTriggerUninstall = (app) => {
    uninstallApp(app.packageId)
    setTimeout(() => setActiveContextMenu(null), 250)
  }

  const handleOpenAppInfo = (app) => {
    openAppSettings(app.packageId)
    setTimeout(() => setActiveContextMenu(null), 250)
  }

  return {
    activeContextMenu, setActiveContextMenu,
    toastText, setToastText,
    handleContextMenu,
    handleLockApp,
    handleTriggerUninstall,
    handleOpenAppInfo,
    menuProps: {
      onRename: handleRename,
      onAddToFolder: handleAddToFolder,
      onShortcutError: handleShortcutError,
    },
    dialogProps: {
      dialog: appDialog,
      onClose: () => setAppDialog(null),
      onToast: setToastText,
    },
  }
}
