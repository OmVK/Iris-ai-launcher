import { launchApp, launchAppShortcut, revokeVaultSession } from '../components/LauncherPlugin'
import { useAppStore } from '../stores/appStore'

export function needsUnlock(packageId, { lockedApps = [], isVaultUnlocked = false } = {}) {
  return Boolean(packageId) && !isVaultUnlocked && Array.isArray(lockedApps) && lockedApps.includes(packageId)
}

export function askForPin(target) {
  const { setChronoTarget, setShowChronoLock } = useAppStore.getState()
  setChronoTarget(target)
  setShowChronoLock(true)
}

export async function openAppGuarded(packageId, label = null, rect = null) {
  if (needsUnlock(packageId, useAppStore.getState())) {
    askForPin({ packageId, label: label || packageId })
    return { launched: false, locked: true }
  }
  return { launched: Boolean(await launchApp(packageId, label, rect)), locked: false }
}

export async function openShortcutGuarded(packageId, shortcutId) {
  if (needsUnlock(packageId, useAppStore.getState())) {
    askForPin({ packageId, shortcutId })
    return { launched: false, locked: true }
  }
  return { launched: Boolean(await launchAppShortcut(packageId, shortcutId)), locked: false }
}

export function askToRemoveLock(app) {
  askForPin({ removeLock: app.packageId, label: app.label || app.packageId })
}

export function finishWithoutVault(target) {
  const { isVaultUnlocked, setAppLocked } = useAppStore.getState()
  const handled = target === 'set_pin' || Boolean(target?.removeLock)
  if (!handled) return false
  if (target.removeLock) setAppLocked(target.removeLock, false)
  if (!isVaultUnlocked) revokeVaultSession()
  return true
}
