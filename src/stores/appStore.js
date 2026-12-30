import { create } from 'zustand'
import { getLS } from '../utils/storage'
import { setVaultPackages } from '../components/LauncherPlugin'
import { sanitizeRestoredPage } from '../utils/wallpaperBlobUrl'

const loadInitialActivePage = () => {
  try {
    if (typeof sessionStorage !== 'undefined') {
      return sanitizeRestoredPage(sessionStorage.getItem('iris_active_page'))
    }
  } catch {}
  return 'home'
}

export const useAppStore = create((set) => ({
  activePage: loadInitialActivePage(),
  setActivePage: (page) => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('iris_active_page', sanitizeRestoredPage(page))
      }
    } catch {}
    set({ activePage: page })
  },

  updateInfo: null,
  setUpdateInfo: (v) => set({ updateInfo: v }),
  pageTarget: null,
  setPageTarget: (v) => set({ pageTarget: v }),

  isAppActive: true,
  setIsAppActive: (v) => set({ isAppActive: v }),

  setupComplete: getLS('iris_setup_complete', '') !== '',
  setSetupComplete: (v) => { localStorage.setItem('iris_setup_complete', v ? 'true' : ''); set({ setupComplete: !!v }) },

  // Vault / Lock
  showChronoLock: false,
  chronoTarget: null,
  isVaultUnlocked: false,
  showVaultExplorer: false,
  vaultTab: 'FILES',
  lockedApps: (() => {
    try {
      const cached = localStorage.getItem('iris_locked_apps')
      const parsed = cached ? JSON.parse(cached) : []
      return Array.isArray(parsed) ? parsed : []
    } catch { return [] }
  })(),

  setShowChronoLock: (v) => set({ showChronoLock: v }),
  setChronoTarget: (v) => set({ chronoTarget: v }),
  setIsVaultUnlocked: (v) => set({ isVaultUnlocked: v }),
  setShowVaultExplorer: (v) => set({ showVaultExplorer: v }),
  setVaultTab: (v) => set({ vaultTab: v }),
  setLockedApps: (updater) => set((s) => {
    const next = typeof updater === 'function' ? updater(s.lockedApps) : updater
    try {
      localStorage.setItem('iris_locked_apps', JSON.stringify(next))
      setVaultPackages(next).catch(() => { })
    } catch { }
    return { lockedApps: next }
  }),
  toggleAppLock: (packageId) => set((s) => {
    const next = s.lockedApps.includes(packageId)
      ? s.lockedApps.filter(p => p !== packageId)
      : [...s.lockedApps, packageId]
    try {
      localStorage.setItem('iris_locked_apps', JSON.stringify(next))
      setVaultPackages(next).catch(() => { })
    } catch { }
    return { lockedApps: next }
  }),

  // Arc Search
  showArcSearch: false,
  setShowArcSearch: (v) => set({ showArcSearch: v }),
}))
