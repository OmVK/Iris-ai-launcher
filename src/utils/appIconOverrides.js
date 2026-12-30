const nativeIconUrl = (app) => `https://localhost/__iris_icon__/${app.packageId}`

export function withCustomIcon(app, icon, fromPack = false) {
  const baseIcon = app.customIcon ? app.baseIcon : app.icon
  return { ...app, baseIcon, customIcon: icon, icon, iconFromPack: fromPack }
}

export function withoutCustomIcon(app, isNativePlatform = false) {
  if (!app.customIcon) return app
  const next = { ...app, icon: app.baseIcon || (isNativePlatform ? nativeIconUrl(app) : 'apps') }
  delete next.baseIcon
  delete next.customIcon
  delete next.iconFromPack
  return next
}

export function applyIconPack(apps, iconMap, isNativePlatform = false) {
  let matched = 0
  const next = apps.map(app => {
    if (app.customIcon && !app.iconFromPack) return app
    const icon = iconMap[app.packageId] || iconMap[app.rawPackageId]
    if (!icon) return withoutCustomIcon(app, isNativePlatform)
    matched++
    return withCustomIcon(app, icon, true)
  })
  return { apps: next, matched }
}

export function removeIconPack(apps, isNativePlatform = false) {
  return apps.map(app => app.iconFromPack ? withoutCustomIcon(app, isNativePlatform) : app)
}

export function shrinkIcon(dataUrl, size = 96) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const scale = Math.min(size / (img.width || size), size / (img.height || size))
      const w = (img.width || size) * scale
      const h = (img.height || size) * scale
      canvas.getContext('2d').drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
      resolve(canvas.toDataURL('image/webp', 0.85))
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

export async function shrinkIconMap(iconMap) {
  const entries = await Promise.all(Object.entries(iconMap).map(async ([pkg, icon]) => [pkg, await shrinkIcon(icon)]))
  return Object.fromEntries(entries.filter(([, icon]) => icon))
}

export function packAppsForStorage(apps) {
  return JSON.stringify(apps.map(app => app.customIcon && app.icon === app.customIcon ? { ...app, icon: undefined } : app))
}

export function unpackStoredApps(raw) {
  return JSON.parse(raw).map(app => app.customIcon && !app.icon ? { ...app, icon: app.customIcon } : app)
}
