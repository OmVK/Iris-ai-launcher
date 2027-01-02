import { useCallback } from 'react'
import { useAppStore } from '../stores/appStore'
import { askForPin, needsUnlock, openAppGuarded } from '../utils/lockedLaunch'

export default function usePageRouter({ setActivePage, setChronoTarget, setShowChronoLock, setShowVaultExplorer }) {
  const handleLaunchApp = useCallback((app) => {
    if (!app) return
    const target = typeof app === 'string' ? { packageId: app } : app
    if (needsUnlock(target.packageId, useAppStore.getState())) askForPin(target)
    else if (target.path) setActivePage(target.path)
    else if (target.packageId) openAppGuarded(target.packageId, target.label)
  }, [setActivePage])

  const handleTriggerVault = useCallback(() => {
    if (useAppStore.getState().isVaultUnlocked) setShowVaultExplorer(true)
    else { setChronoTarget(null); setShowChronoLock(true) }
  }, [setChronoTarget, setShowChronoLock, setShowVaultExplorer])

  const handleTriggerChronoLock = useCallback((t) => {
    setChronoTarget(t); setShowChronoLock(true)
  }, [setChronoTarget, setShowChronoLock])

  return { handleLaunchApp, handleTriggerVault, handleTriggerChronoLock }
}
