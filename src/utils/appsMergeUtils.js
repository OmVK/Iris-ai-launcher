export function autoPinDefaults(apps) {
  const isEssential = (app) => {
    if (app.isClone) return 0
    const pkg = (app.rawPackageId || app.packageId || '').toLowerCase()
    const lbl = (app.label || '').toLowerCase()
    const cat = (app.cat || '').toUpperCase()
    if (pkg.includes('dialer') || pkg.includes('phone') || lbl === 'phone' || cat === 'COMMUNICATION') return 1
    if (pkg.includes('messaging') || pkg.includes('message') || pkg.includes('.mms') || lbl.includes('message')) return 2
    if (pkg.includes('chrome') || pkg.includes('browser') || pkg.includes('firefox') || lbl.includes('browser') || lbl.includes('chrome')) return 3
    if (pkg.includes('camera') || lbl.includes('camera')) return 4
    if (pkg.includes('gallery') || pkg.includes('photos') || lbl.includes('photos') || lbl.includes('gallery')) return 5
    if (pkg.includes('settings') || lbl === 'settings') return 6
    return 0
  }

  const matches = apps
    .map(app => ({ app, score: isEssential(app) }))
    .filter(x => x.score > 0)
    .sort((a, b) => a.score - b.score)

  const pinned = new Set()
  matches.slice(0, 6).forEach(m => pinned.add(m.app.packageId))

  if (pinned.size < 4 && apps.length > 0) {
    apps.filter(a => !a.isClone).slice(0, 4).forEach(a => pinned.add(a.packageId))
  }

  return apps.map(app => ({
    ...app,
    isHome: pinned.has(app.packageId)
  }))
}

export function mergeInstalledAppsList(currentApps = [], nativeApps = [], irisPackageIds = new Set()) {
  if (!Array.isArray(nativeApps) || nativeApps.length === 0) {
    return { changed: false, apps: currentApps }
  }
  const filtered = nativeApps.filter(
    app => !irisPackageIds.has(app.packageId) && !irisPackageIds.has(app.rawPackageId)
  )
  const existingMap = new Map((currentApps || []).map(a => [a.packageId, a]))
  const hasAnyHome = (currentApps || []).some(a => a.isHome)

  let updated = filtered.map(app => {
    const existing = existingMap.get(app.packageId)
    if (existing) {
      const nextIcon = existing.customIcon || app.icon || existing.icon
      return {
        ...existing,
        ...app,
        isHome: existing.isHome ?? false,
        customIcon: existing.customIcon,
        customLabel: existing.customLabel,
        icon: nextIcon
      }
    }
    return {
      ...app,
      isHome: Boolean(app.isHome)
    }
  })

  if (!hasAnyHome && existingMap.size === 0 && updated.length > 0) {
    updated = autoPinDefaults(updated)
  }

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
  const stripped = currentApps.map(app => {
    const next = { ...app }
    delete next.customLabel
    delete next.customIcon
    if (isNativePlatform && next.packageId) {
      next.icon = `https://localhost/__iris_icon__/${next.packageId}`
    }
    next.isHome = false
    return next
  })
  return autoPinDefaults(stripped)
}
