import { withoutCustomIcon } from './appIconOverrides.js'
import { withoutCustomLabel } from './appNames.js'

export function mergeInstalledAppsList(currentApps = [], nativeApps = [], irisPackageIds = new Set()) {
  if (!Array.isArray(nativeApps) || nativeApps.length === 0) {
    return { changed: false, apps: currentApps }
  }
  const filtered = nativeApps.filter(
    app => !irisPackageIds.has(app.packageId) && !irisPackageIds.has(app.rawPackageId)
  )
  const existingMap = new Map((currentApps || []).map(a => [a.packageId, a]))

  const updated = filtered.map(app => {
    const existing = existingMap.get(app.packageId)
    if (existing) {
      const nextIcon = existing.customIcon || app.icon || existing.icon
      return {
        ...existing,
        ...app,
        isHome: existing.isHome ?? false,
        customIcon: existing.customIcon,
        customLabel: existing.customLabel,
        baseLabel: existing.customLabel ? app.label : undefined,
        label: existing.customLabel || app.label,
        icon: nextIcon
      }
    }
    return {
      ...app,
      isHome: Boolean(app.isHome)
    }
  })

  const nonNativeApps = (currentApps || []).filter(a => a.path && !a.packageId)
  const finalApps = [...nonNativeApps, ...updated]

  if (finalApps.length === (currentApps || []).length) {
    let identical = true
    for (let i = 0; i < finalApps.length; i++) {
      const a = finalApps[i]
      const b = currentApps[i]
      if (
        a.packageId !== b.packageId ||
        a.rawPackageId !== b.rawPackageId ||
        a.userSerial !== b.userSerial ||
        Boolean(a.isClone) !== Boolean(b.isClone) ||
        a.label !== b.label ||
        a.isHome !== b.isHome ||
        a.customLabel !== b.customLabel ||
        a.baseLabel !== b.baseLabel ||
        a.customIcon !== b.customIcon ||
        a.icon !== b.icon
      ) {
        identical = false
        break
      }
    }
    if (identical) {
      return { changed: false, apps: currentApps }
    }
  }

  return { changed: true, apps: finalApps }
}

export function buildResetAppsState(currentApps = [], isNativePlatform = false) {
  if (!Array.isArray(currentApps) || currentApps.length === 0) return []
  return currentApps.map(app => {
    const next = { ...withoutCustomLabel(withoutCustomIcon(app, isNativePlatform)) }
    if (isNativePlatform && next.packageId) {
      next.icon = `https://localhost/__iris_icon__/${next.packageId}`
    }
    next.isHome = false
    return next
  })
}

export function describeAppsReset({ home, folders, hidden, icons, names }) {
  const count = (n, one, many) => n > 0 && `${n} ${n === 1 ? one : many}`
  const parts = [
    count(home, 'home app', 'home apps'),
    count(folders, 'home folder', 'home folders'),
    count(hidden, 'hidden app', 'hidden apps'),
    count(icons, 'custom icon', 'custom icons'),
    count(names, 'custom name', 'custom names'),
  ].filter(Boolean)
  return parts.length > 0 ? `Done. Reset ${parts.join(', ')}.` : 'Nothing to reset. Your apps are already at default.'
}
