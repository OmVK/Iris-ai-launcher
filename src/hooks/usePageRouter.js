import { useCallback } from 'react'
import { launchApp } from '../components/LauncherPlugin'
import { useAppStore } from '../stores/appStore'

export default function usePageRouter({ setActivePage, setChronoTarget, setShowChronoLock, setShowVaultExplorer }) {
  const handleLaunchApp = useCallback((app) => {
    if (!app) return
    const pkg = typeof app === 'string' ? app : app.packageId
    const { lockedApps, isVaultUnlocked: vaultOpen } = useAppStore.getState()
    const isLocked = pkg && Array.isArray(lockedApps) && lockedApps.includes(pkg)

    if (isLocked && !vaultOpen) {
      const targetObj = typeof app === 'string' ? { packageId: app } : app
      setChronoTarget(targetObj)
      setShowChronoLock(true)
      return
    }

    if (typeof app === 'string') {
      launchApp(app)
    } else if (app.path) {
      setActivePage(app.path)
    } else if (app.packageId) {
      launchApp(app.packageId, app.label)
    }
  }, [setActivePage, setChronoTarget, setShowChronoLock])

  const handleTriggerVault = useCallback(() => {
    if (useAppStore.getState().isVaultUnlocked) setShowVaultExplorer(true)
    else { setChronoTarget(null); setShowChronoLock(true) }
  }, [setChronoTarget, setShowChronoLock, setShowVaultExplorer])

  const handleTriggerChronoLock = useCallback((t) => {
    setChronoTarget(t); setShowChronoLock(true)
  }, [setChronoTarget, setShowChronoLock])

  return { handleLaunchApp, handleTriggerVault, handleTriggerChronoLock }
}
