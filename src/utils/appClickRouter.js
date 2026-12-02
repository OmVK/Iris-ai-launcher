import { recordAppLaunch } from './predictiveRanker'

export function routeAppClick(app, { onNavigate, launchApp, onTriggerChronoLock, lockedApps = [], isVaultUnlocked = false }, rect = null) {
  if (!app) return false
  if (app.path) {
    onNavigate(app.path)
  } else {
    const isLocked = Array.isArray(lockedApps) && lockedApps.includes(app.packageId)
    if (isLocked && !isVaultUnlocked && onTriggerChronoLock) {
      onTriggerChronoLock(app)
    } else {
      recordAppLaunch(app.packageId)
      launchApp(app.packageId, app.label, rect || app._clickRect || null)
    }
  }
  return true
}
