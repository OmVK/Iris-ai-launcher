import { packAppsForStorage, unpackStoredApps } from '../utils/appIconOverrides'
import { create } from 'zustand'
import { useThemeStore } from './themeStore'
import { clearHomeLayout } from '../utils/homeWidgets'
import { getInstalledApps, isNative } from '../components/LauncherPlugin'
import { BUILTIN_APPS as DEFAULT_APPS } from '../utils/constants'
import { mergeInstalledAppsList, buildResetAppsState } from '../utils/appsMergeUtils'
import { recordAppLaunch as recordPredictiveLaunch } from '../utils/predictiveRanker'

const IRIS_PACKAGE_IDS = new Set([
  'com.iris.settings', 'com.iris.optics',
  'com.stitch.iris.vault', 'com.iris.assistant', 'com.iris.widgets',
  'com.iris.media', 'com.iris.private'
])

const HIDDEN_APPS_KEY = 'iris_hidden_apps'
const APP_FREQUENCY_KEY = 'iris_app_frequency'

const loadApps = () => {
  try {
    const cached = localStorage.getItem('installed_apps')
    if (cached) {
      const parsed = unpackStoredApps(cached)
      let mutated = false
      const filtered = []
      for (const app of parsed) {
        if (IRIS_PACKAGE_IDS.has(app.packageId)) {
          mutated = true
          continue
        }
        if (isNative && app.packageId && !app.customIcon && typeof app.icon === 'string' && app.icon.startsWith('data:image/')) {
          app.icon = `https://localhost/__iris_icon__/${app.packageId}`
          mutated = true
        }
        filtered.push(app)
      }
      if (mutated) {
        localStorage.setItem('installed_apps', packAppsForStorage(filtered))
      }
      return filtered
    }
    return DEFAULT_APPS
  } catch {
    return DEFAULT_APPS
  }
}

const loadHiddenApps = () => {
  try {
    const raw = localStorage.getItem(HIDDEN_APPS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch { return [] }
}

const loadAppFrequency = () => {
  try {
    const raw = localStorage.getItem(APP_FREQUENCY_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

try {
  const cf = localStorage.getItem('iris_custom_folders')
  if (cf) {
    const parsed = JSON.parse(cf)
    const filtered = parsed.filter(f => !f.isIrisFolder)
    if (filtered.length !== parsed.length) {
      localStorage.setItem('iris_custom_folders', JSON.stringify(filtered))
    }
  }
} catch {}

let persistAppsTimer = null
function persistInstalledAppsDeferred(apps) {
  if (persistAppsTimer) clearTimeout(persistAppsTimer)
  persistAppsTimer = setTimeout(() => {
    try {
      localStorage.setItem('installed_apps', packAppsForStorage(apps))
    } catch {}
    persistAppsTimer = null
  }, 250)
}

const prewarmedIcons = new Set()
export function prewarmAppIcons(apps, limit = 40) {
  if (typeof window === 'undefined' || !Array.isArray(apps)) return
  let idx = 0
  let count = 0
  const decodeNextBatch = () => {
    let batchCount = 0
    while (idx < apps.length && count < limit && batchCount < 6) {
      const src = apps[idx]?.customIcon || apps[idx]?.icon
      idx++
      if (src && typeof src === 'string' && (src.startsWith('http') || src.startsWith('data:')) && !prewarmedIcons.has(src)) {
        prewarmedIcons.add(src)
        const img = new Image()
        img.decoding = 'async'
        img.src = src
        count++
        batchCount++
      }
    }
    if (idx < apps.length && count < limit) {
      setTimeout(decodeNextBatch, 40)
    }
  }
  setTimeout(decodeNextBatch, 250)
}

export const useAppsStore = create((set, get) => ({
  installedApps: loadApps(),
  hiddenApps: loadHiddenApps(),
  appFrequency: loadAppFrequency(),

  setInstalledApps: (updater) => set((s) => {
    const next = typeof updater === 'function' ? updater(s.installedApps) : updater
    persistInstalledAppsDeferred(next)
    return { installedApps: next }
  }),

  toggleHiddenApp: (packageId) => set((s) => {
    const hidden = s.hiddenApps.includes(packageId)
      ? s.hiddenApps.filter(id => id !== packageId)
      : [...s.hiddenApps, packageId]
    localStorage.setItem(HIDDEN_APPS_KEY, JSON.stringify(hidden))
    return { hiddenApps: hidden }
  }),

  setHiddenApp: (packageId, hidden) => set((s) => {
    const alreadyHidden = s.hiddenApps.includes(packageId)
    const next = hidden
      ? (alreadyHidden ? s.hiddenApps : [...s.hiddenApps, packageId])
      : (alreadyHidden ? s.hiddenApps.filter(id => id !== packageId) : s.hiddenApps)
    localStorage.setItem(HIDDEN_APPS_KEY, JSON.stringify(next))
    return { hiddenApps: next }
  }),

  isAppHidden: (packageId) => get().hiddenApps.includes(packageId),

  recordAppLaunch: (packageId) => {
    if (!packageId) return
    setTimeout(() => {
      recordPredictiveLaunch(packageId)
      set((s) => {
        const freq = { ...s.appFrequency }
        freq[packageId] = (freq[packageId] || 0) + 1
        try {
          localStorage.setItem(APP_FREQUENCY_KEY, JSON.stringify(freq))
        } catch {}
        return { appFrequency: freq }
      })
    }, 350)
  },

  getAppFrequency: (packageId) => get().appFrequency[packageId] || 0,

  mergeNativeApps: (nativeApps) => set((s) => {
    const currentApps = s.installedApps || []
    const { changed, apps: finalApps } = mergeInstalledAppsList(currentApps, nativeApps, IRIS_PACKAGE_IDS)
    if (!changed) {
      prewarmAppIcons(currentApps)
      return s
    }
    persistInstalledAppsDeferred(finalApps)
    prewarmAppIcons(finalApps)
    return { installedApps: finalApps }
  }),

  resetToDefaults: () => {
    if (persistAppsTimer) {
      clearTimeout(persistAppsTimer)
      persistAppsTimer = null
    }
    const current = get().installedApps || []
    const { homeScreenFolders, setHomeScreenFolders } = useThemeStore.getState()
    const summary = {
      home: current.filter(app => app.isHome).length,
      folders: homeScreenFolders.length,
      hidden: get().hiddenApps.length,
      icons: current.filter(app => app.customIcon).length,
      names: current.filter(app => app.customLabel).length,
    }
    const resetApps = buildResetAppsState(get().installedApps || DEFAULT_APPS, isNative)
    try {
      localStorage.setItem(HIDDEN_APPS_KEY, JSON.stringify([]))
      localStorage.setItem('iris_active_icon_pack', 'DEFAULT')
      localStorage.setItem('installed_apps', JSON.stringify(resetApps))
    } catch {}
    setHomeScreenFolders([])
    clearHomeLayout()
    set({ installedApps: resetApps, hiddenApps: [] })
    get().loadNativeApps()
    return summary
  },

  loadNativeApps: async () => {
    if (!isNative) return
    try {
      const apps = await getInstalledApps()
      if (apps && apps.length > 0) {
        get().mergeNativeApps(apps)
      }
    } catch (e) {
      console.error("Failed to load apps:", e)
    }
  },
}))

prewarmAppIcons(useAppsStore.getState().installedApps)
