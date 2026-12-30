import { create } from 'zustand'
import { getLS, getLSNum, getLSBool } from '../utils/storage'
import { getSystemWallpaper, saveCustomWallpaperNative, isNative } from '../components/LauncherPlugin'
import WallpaperManager from '../utils/WallpaperManager'
import MaterialYou from '../utils/MaterialYou'

const currentWpMode = getLS('wallpaper', 'SYSTEM')
WallpaperManager.moveOldSystemWallpaper()
const existingCustomWp = getLS('custom_wallpaper', '')

export const useThemeStore = create((set, get) => ({
  themeColor: getLS('theme_color', 'cyan'),
  glassOpacity: getLSNum('glass_opacity', 75),
  glassBlur: getLSNum('glass_blur', 50),
  barOpacity: getLSNum('bar_opacity', 62),
  wallpaper: getLS('wallpaper', 'SYSTEM'),
  hasCustomWallpaper: (() => {
    try {
      const cw = getLS('custom_wallpaper', '')
      if (cw.length > 10000000) {
        localStorage.removeItem('custom_wallpaper')
        return false
      }
      return !!cw
    } catch { return false }
  })(),
  wallpaperVersion: 0,
  dynamicColorEnabled: MaterialYou.isDynamicColorEnabled(),
  dynamicPalette: MaterialYou.getCachedColors(),
  dpiScale: getLSNum('dpi_scale', 100),
  textSize: getLSNum('text_size', 100),
  gridColumns: getLSNum('grid_columns', 5),
  gridRows: getLSNum('grid_rows', 5),
  homeIconSize: getLSNum('home_icon_size', 100),
  homeTextSize: getLSNum('home_text_size', 100),
  drawerIconSize: getLSNum('drawer_icon_size', 100),
  drawerTextSize: getLSNum('drawer_text_size', 100),
  layoutStyle: getLS('layout_style', 'CENTERED'),
  drawerLayout: getLS('drawer_layout', 'GRID'),
  showAppLabels: getLSBool('show_app_labels', true),
  notificationDots: getLS('notification_dots', 'DOT'),
  showDrawerSearch: getLSBool('show_drawer_search', true),
  use24HourClock: getLSBool('use_24_hour_clock', true),
  fullscreenActive: getLSBool('fullscreen_active', false),
  pageTransitionEffect: getLS('page_transition_effect', 'GESTURE'),
  pageTransitionSpeed: getLSNum('iris_page_transition_speed', 300),
  pageTransitionEasing: getLS('page_transition_easing', 'SMOOTH'),
  globalIconTheme: getLS('global_icon_theme', 'DEFAULT'),
  activeLiveWallpaper: getLS('active_live_wallpaper', 'NONE'),
  darkGlassTheme: getLSBool('dark_glass_theme', true),
  homePages: (() => {
    try {
      const raw = localStorage.getItem('home_pages')
      const parsed = raw ? JSON.parse(raw) : null
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [{ id: 1, pinnedApps: [], pinnedFolders: [] }]
    } catch { return [{ id: 1, pinnedApps: [], pinnedFolders: [] }] }
  })(),
  activeHomePage: 1,
  iconShape: (() => {
    const s = getLS('icon_shape', 'squircle')
    return s === 'HEXAGON' ? 'squircle' : s
  })(),
  dockColumns: getLSNum('dock_columns', 5),
  dockBackground: getLS('dock_background', 'glass'),
  homeScreenFolders: (() => {
    try {
      const raw = localStorage.getItem('home_screen_folders')
      const parsed = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed : []
    } catch { return [] }
  })(),
  wallpaperBlur: getLSNum('wallpaper_blur', 0),
  wallpaperVignette: getLSNum('wallpaper_vignette', 0),
  islandProfile: getLS('iris_island_profile', 'BALANCED'),
  islandWidthScale: getLSNum('iris_island_width_scale', 100),
  islandHeightScale: getLSNum('iris_island_height_scale', 100),
  islandBottom: 0,
  setIslandBottom: (islandBottom) => set({ islandBottom }),
  islandTopMargin: getLSNum('iris_island_top_margin', 0),
  dockHoldAssistant: getLSBool('iris_dock_hold_assistant', false),
  notifPopupsEnabled: getLSBool('iris_notif_popups_enabled', true),

  setThemeColor: (v) => {
    try { localStorage.setItem('theme_color', v) } catch {}
    MaterialYou.setDynamicColorEnabled(false)
    set({ themeColor: v, dynamicColorEnabled: false })
  },
  setDynamicColorEnabled: (v) => {
    MaterialYou.setDynamicColorEnabled(v)
    set({ dynamicColorEnabled: v })
    get().refreshDynamicPalette()
  },
  refreshDynamicPalette: async () => {
    if (!get().dynamicColorEnabled) return
    const wallpaper = get().wallpaper
    const palette = await MaterialYou.getWallpaperPalette(wallpaper, WallpaperManager.getActivePhoto(wallpaper))
    if (get().wallpaper !== wallpaper) return
    MaterialYou.cacheColors(palette)
    set({ dynamicPalette: palette })
  },
  setGlassBlur: (v) => { try { localStorage.setItem('glass_blur', v) } catch {} set({ glassBlur: v }) },
  setBarOpacity: (v) => { try { localStorage.setItem('bar_opacity', v) } catch {} set({ barOpacity: v }) },
  setGlassOpacity: (v) => { try { localStorage.setItem('glass_opacity', v) } catch {} set({ glassOpacity: v }) },
  setWallpaper: (v) => {
    try { localStorage.setItem('wallpaper', v) } catch {}
    set({ wallpaper: v })
    if (v === 'SYSTEM') {
      get().syncSystemWallpaper()
    }
    get().refreshDynamicPalette()
  },
  applyCustomPhoto: async (dataUrl) => {
    const saved = await WallpaperManager.setCustomWallpaper(dataUrl)
    if (!saved) return false
    set(s => ({ hasCustomWallpaper: true, wallpaperVersion: s.wallpaperVersion + 1 }))
    get().setWallpaper('CUSTOM')
    return true
  },
  setDpiScale: (v) => { try { localStorage.setItem('dpi_scale', v) } catch {} set({ dpiScale: v }) },
  setTextSize: (v) => { try { localStorage.setItem('text_size', v) } catch {} set({ textSize: v }) },
  setGridColumns: (v) => { try { localStorage.setItem('grid_columns', v) } catch {} set({ gridColumns: v }) },
  setGridRows: (v) => { try { localStorage.setItem('grid_rows', v) } catch {} set({ gridRows: v }) },
  setHomeIconSize: (v) => { try { localStorage.setItem('home_icon_size', v) } catch {} set({ homeIconSize: v }) },
  setHomeTextSize: (v) => { try { localStorage.setItem('home_text_size', v) } catch {} set({ homeTextSize: v }) },
  setDrawerIconSize: (v) => { try { localStorage.setItem('drawer_icon_size', v) } catch {} set({ drawerIconSize: v }) },
  setDrawerTextSize: (v) => { try { localStorage.setItem('drawer_text_size', v) } catch {} set({ drawerTextSize: v }) },
  setLayoutStyle: (v) => { try { localStorage.setItem('layout_style', v) } catch {} set({ layoutStyle: v }) },
  setDrawerLayout: (v) => { try { localStorage.setItem('drawer_layout', v) } catch {} set({ drawerLayout: v }) },
  setNotificationDots: (v) => { try { localStorage.setItem('notification_dots', v) } catch {} set({ notificationDots: v }) },
  setShowAppLabels: (v) => { try { localStorage.setItem('show_app_labels', v) } catch {} set({ showAppLabels: v }) },
  setShowDrawerSearch: (v) => { try { localStorage.setItem('show_drawer_search', v) } catch {} set({ showDrawerSearch: v }) },
  setUse24HourClock: (v) => { try { localStorage.setItem('use_24_hour_clock', v) } catch {} set({ use24HourClock: v }) },
  setFullscreenActive: (v) => { try { localStorage.setItem('fullscreen_active', v) } catch {} set({ fullscreenActive: v }) },
  setGlobalIconTheme: (v) => { try { localStorage.setItem('global_icon_theme', v) } catch {} set({ globalIconTheme: v }) },
  setActiveLiveWallpaper: (v) => { try { localStorage.setItem('active_live_wallpaper', v) } catch {} set({ activeLiveWallpaper: v }) },
  setDarkGlassTheme: (v) => { try { localStorage.setItem('dark_glass_theme', v) } catch {} set({ darkGlassTheme: v }) },
  setPageTransitionEffect: (v) => { try { localStorage.setItem('page_transition_effect', v) } catch {} set({ pageTransitionEffect: v }) },
  setPageTransitionSpeed: (v) => { try { localStorage.setItem('iris_page_transition_speed', v) } catch {} set({ pageTransitionSpeed: v }) },
  setPageTransitionEasing: (v) => { try { localStorage.setItem('page_transition_easing', v) } catch {} set({ pageTransitionEasing: v }) },
  setHomePages: (v) => {
    let pages = v
    if (typeof v === 'number') {
      const current = get().homePages
      const currentArr = Array.isArray(current) ? current : [{ id: 1, pinnedApps: [], pinnedFolders: [] }]
      const targetCount = Math.max(1, Math.min(5, v))
      pages = Array.from({ length: targetCount }, (_, i) => {
        return currentArr[i] || { id: i + 1, pinnedApps: [], pinnedFolders: [] }
      })
    }
    try { localStorage.setItem('home_pages', JSON.stringify(pages)) } catch {}
    set({ homePages: pages })
  },
  setActiveHomePage: (v) => set({ activeHomePage: v }),
  setIconShape: (v) => { try { localStorage.setItem('icon_shape', v) } catch {} set({ iconShape: v }) },
  setDockColumns: (v) => { try { localStorage.setItem('dock_columns', v) } catch {} set({ dockColumns: v }) },
  setDockBackground: (v) => { try { localStorage.setItem('dock_background', v) } catch {} set({ dockBackground: v }) },
  setHomeScreenFolders: (v) => {
    const folders = typeof v === 'function' ? v(get().homeScreenFolders) : v
    try { localStorage.setItem('home_screen_folders', JSON.stringify(folders)) } catch {}
    set({ homeScreenFolders: folders })
  },
  setWallpaperBlur: (v) => { try { localStorage.setItem('wallpaper_blur', v) } catch {} set({ wallpaperBlur: v }) },
  setWallpaperVignette: (v) => { try { localStorage.setItem('wallpaper_vignette', v) } catch {} set({ wallpaperVignette: v }) },
  setIslandProfile: (v) => { try { localStorage.setItem('iris_island_profile', v) } catch {} set({ islandProfile: v }) },
  setIslandWidthScale: (v) => { try { localStorage.setItem('iris_island_width_scale', v) } catch {} set({ islandWidthScale: v }) },
  setIslandHeightScale: (v) => { try { localStorage.setItem('iris_island_height_scale', v) } catch {} set({ islandHeightScale: v }) },
  setIslandTopMargin: (v) => { try { localStorage.setItem('iris_island_top_margin', v) } catch {} set({ islandTopMargin: v }) },
  setDockHoldAssistant: (v) => { try { localStorage.setItem('iris_dock_hold_assistant', String(v)) } catch {} set({ dockHoldAssistant: v }) },
  setNotifPopupsEnabled: (v) => { try { localStorage.setItem('iris_notif_popups_enabled', String(v)) } catch {} set({ notifPopupsEnabled: v }) },

  syncSystemWallpaper: async () => {
    try {
      if (!isNative) return
      const result = await getSystemWallpaper()
      if (result?.wallpaper) {
        try { localStorage.setItem('system_wallpaper', result.wallpaper) } catch {}
        set(s => ({ wallpaperVersion: s.wallpaperVersion + 1 }))
        if (get().wallpaper === 'SYSTEM') get().refreshDynamicPalette()
      }
    } catch (e) {
      console.warn('System wallpaper sync failed:', e)
    }
  },
}))

if (currentWpMode === 'SYSTEM') {
  setTimeout(() => useThemeStore.getState().syncSystemWallpaper(), WallpaperManager.getActivePhoto('SYSTEM') ? 4000 : 0)
}
if (isNative && existingCustomWp.startsWith('data:image/')) {
  saveCustomWallpaperNative(existingCustomWp).then((url) => {
    if (url) {
      try { localStorage.setItem('custom_wallpaper', url) } catch {}
      useThemeStore.setState({ hasCustomWallpaper: true })
    }
  }).catch(() => {})
}
