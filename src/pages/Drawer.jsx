import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { motion } from 'motion/react'
import { useShallow } from 'zustand/react/shallow'
import FolderModal from '../components/FolderModal'
import { FolderSample } from '../components/FolderParts'
import { useAppContextMenu } from '../hooks/useAppContextMenu'
import AppContextMenu from '../components/AppContextMenu'
import AppMenuDialogs from '../components/AppMenuDialogs'
import { appMatchesQuery } from '../utils/appNames'
import { isPageWidget, useHomeLayoutStore } from '../stores/homeLayoutStore'
import { clearHomeLayout } from '../utils/homeWidgets'
import { placeOnHome } from '../utils/homePlacement'
import DrawerGrid from '../components/drawer/DrawerGrid'
import DrawerList, { ListSample } from '../components/drawer/DrawerList'
import DrawerCategories from '../components/drawer/DrawerCategories'
import DrawerMesh from '../components/drawer/DrawerMesh'
import { launchApp } from '../components/LauncherPlugin'
import { routeAppClick } from '../utils/appClickRouter'
import { getPredictedApps } from '../utils/predictiveRanker'
import { useThemeStore } from '../stores/themeStore'
import { useAppsStore } from '../stores/appsStore'
import { drawerTravel, settleDrawerSheet } from '../utils/drawerSheet'
import { motionOn } from '../utils/motionOrigin'
import useRubberBandOverscroll from '../hooks/useRubberBandOverscroll'
import DrawerToast from '../components/drawer/DrawerToast'
import ThemedSelect from '../components/ThemedSelect'
import useNativeDrawerContent from '../hooks/useNativeDrawerContent'
import { useNativeDrawerOn } from '../utils/nativeDrawer'

const CATEGORY_PATTERNS = {
  COMMUNICATION: ['whatsapp', 'telegram', 'discord', 'signal', 'messaging', 'message', 'mail', 'slack', 'teams', 'zoom', 'skype', 'snapchat', 'instagram', 'facebook', 'twitter', 'reddit'],
  MEDIA: ['spotify', 'youtube', 'music', 'netflix', 'video', 'tiktok', 'camera', 'gallery', 'photo', 'media', 'player', 'podcast', 'radio'],
  GAMES: ['game', 'play', 'games', 'gaming', 'esports'],
  SYSTEM: ['settings', 'android', 'google', 'system', 'phone', 'dialer', 'contacts', 'calendar', 'clock', 'calculator', 'files', 'file', 'manager'],
  PRODUCTIVITY: ['docs', 'sheets', 'slides', 'drive', 'office', 'notion', 'todo', 'task', 'note', 'evernote', 'trello', 'asana'],
  FINANCE: ['bank', 'pay', 'wallet', 'finance', 'stock', 'crypto', 'coin', 'trade'],
  HEALTH: ['health', 'fitness', 'workout', 'run', 'meditat', 'sleep', 'step'],
  TRAVEL: ['maps', 'map', 'navigation', 'uber', 'lyft', 'travel', 'flight', 'hotel'],
  SHOPPING: ['shop', 'store', 'amazon', 'ebay', 'market', 'buy'],
}

const categoryCache = new Map()

function detectCategory(app) {
  if (!app?.packageId) return app?.cat || 'OTHER'
  const cached = categoryCache.get(app.packageId)
  if (cached) return cached

  const pkg = (app.packageId || '').toLowerCase()
  const label = (app.label || '').toLowerCase()
  const combined = `${pkg} ${label}`
  for (const [cat, patterns] of Object.entries(CATEGORY_PATTERNS)) {
    if (patterns.some(p => combined.includes(p))) {
      categoryCache.set(app.packageId, cat)
      return cat
    }
  }
  const fallback = app.cat || 'OTHER'
  categoryCache.set(app.packageId, fallback)
  return fallback
}

function Drawer({
  onNavigate,
  onTriggerChronoLock,
  onTriggerVault,
  isVaultUnlocked,
  installedApps = [],
  setInstalledApps,
  lockedApps = [],
  onToggleAppLock,
  drawerSheetRef,
  mainRef,
  isAppActive = true,
}) {
  const { gridColumns, gridRows, showAppLabels, showDrawerSearch, globalIconTheme, drawerIconSize, drawerTextSize, drawerLayout, setDrawerLayout, iconShape } = useThemeStore(useShallow(s => ({ gridColumns: s.gridColumns, gridRows: s.gridRows, showAppLabels: s.showAppLabels, showDrawerSearch: s.showDrawerSearch, globalIconTheme: s.globalIconTheme, drawerIconSize: s.drawerIconSize, drawerTextSize: s.drawerTextSize, drawerLayout: s.drawerLayout, setDrawerLayout: s.setDrawerLayout, iconShape: s.iconShape })))
  const hasHomeFolders = useThemeStore(s => s.homeScreenFolders.length > 0)
  const hasHomeWidgets = useHomeLayoutStore(s => s.widgets.some(w => !isPageWidget(w)))
  const { hiddenApps, appFrequency, recordAppLaunch } = useAppsStore()
  
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('ALL')
  const [sortBy, setSortBy] = useState('A-Z')
  const [activeLetter, setActiveLetter] = useState(null)
  const [showHidden, setShowHidden] = useState(false)

  const categorizedApps = useMemo(() => {
    return installedApps.map(app => ({
      ...app,
      detectedCat: detectCategory(app)
    }))
  }, [installedApps])

  const freqDep = sortBy === 'FREQUENCY' ? appFrequency : null

  const predictedApps = useMemo(() => {
    const hiddenSet = new Set(Array.isArray(hiddenApps) ? hiddenApps : [])
    const lockedSet = new Set(Array.isArray(lockedApps) ? lockedApps : [])
    const visible = (Array.isArray(installedApps) ? installedApps : []).filter(
      a => a && !hiddenSet.has(a.packageId) && !lockedSet.has(a.packageId)
    )
    return getPredictedApps(visible, 4)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installedApps, hiddenApps, lockedApps, appFrequency])

  const filteredApps = useMemo(() => {
    const lockedSet = new Set(Array.isArray(lockedApps) ? lockedApps : [])
    const hiddenSet = new Set(Array.isArray(hiddenApps) ? hiddenApps : [])
    const q = searchQuery.trim().toLowerCase()

    return categorizedApps.filter(app => {
      if (lockedSet.has(app.packageId)) return false
      const isHidden = hiddenSet.has(app.packageId)
      if (isHidden && !showHidden) return false
      if (!isHidden && showHidden) return false

      const matchesSearch = !q || appMatchesQuery(app, q)
      const matchesCat = activeCategory === 'ALL' || app.detectedCat === activeCategory
      const matchesLetter = !activeLetter || app.label.charAt(0).toUpperCase() === activeLetter
      return matchesSearch && matchesCat && matchesLetter
    }).sort((a, b) => {
      if (sortBy === 'A-Z') return a.label.localeCompare(b.label)
      if (sortBy === 'Z-A') return b.label.localeCompare(a.label)
      if (sortBy === 'SIZE') {
        const parseSize = (s) => parseFloat(s) || 0
        return parseSize(b.storageSize) - parseSize(a.storageSize)
      }
      if (sortBy === 'FREQUENCY' && freqDep) {
        return (freqDep[b.packageId] || 0) - (freqDep[a.packageId] || 0)
      }
      return 0
    })
  }, [categorizedApps, lockedApps, hiddenApps, showHidden, searchQuery, activeCategory, sortBy, activeLetter, freqDep])

  const [openFolders, setOpenFolders] = useState([])
  const folderTurn = useRef(0)
  const openFolder = useCallback((folder, editing = false) => {
    const turn = ++folderTurn.current
    setOpenFolders(prev => [...prev, { turn, folder, editing }])
  }, [])
  const closeFolder = (turn) => setOpenFolders(prev => prev.filter(f => f.turn !== turn))
  const [customFolders, setCustomFolders] = useState(() => {
    try {
      const cached = localStorage.getItem('iris_custom_folders')
      const parsed = cached ? JSON.parse(cached) : []
      return Array.isArray(parsed) ? parsed : []
    } catch (e) { return [] }
  })

  const {
    activeContextMenu, setActiveContextMenu,
    toastText, setToastText,
    handleContextMenu,
    handleLockApp,
    handleTriggerUninstall,
    handleOpenAppInfo,
    menuProps, dialogProps
  } = useAppContextMenu({ setInstalledApps, onToggleAppLock })

  useEffect(() => { activeContextMenuRef.current = activeContextMenu }, [activeContextMenu])

  const swipeStartPos = useRef(null)
  const activeContextMenuRef = useRef(null)
  const drawerRootRef = useRef(null)
  const scrollRef = useRef(null)
  useRubberBandOverscroll(scrollRef, drawerLayout !== 'MESH')
  const drawerLayoutRef = useRef(drawerLayout)
  drawerLayoutRef.current = drawerLayout
  const onNavigateRef = useRef(onNavigate)
  onNavigateRef.current = onNavigate

  useEffect(() => { localStorage.setItem('iris_custom_folders', JSON.stringify(customFolders)) }, [customFolders])

  const categoriesItems = useMemo(() => customFolders.filter(f => f && f.apps && f.apps.length > 0), [customFolders])

  const autoCategoriesItems = useMemo(() => {
    if (drawerLayout !== 'CATEGORIES') return categoriesItems
    const byCat = {}
    const lockedSet = new Set(Array.isArray(lockedApps) ? lockedApps : [])
    let hiddenSet = new Set()
    try {
      const h = JSON.parse(localStorage.getItem('iris_hidden_apps') || '[]')
      if (Array.isArray(h)) hiddenSet = new Set(h)
    } catch {}
    for (const app of categorizedApps) {
      if (lockedSet.has(app.packageId) || hiddenSet.has(app.packageId)) continue
      const cat = app.detectedCat
      if (!byCat[cat]) byCat[cat] = []
      byCat[cat].push(app.packageId)
    }
    const autoFolders = Object.entries(byCat).map(([cat, apps]) => ({
      id: `auto_${cat.toLowerCase()}`,
      name: cat.charAt(0) + cat.slice(1).toLowerCase(),
      isAuto: true,
      isFolder: true,
      apps: [...new Set(apps)]
    }))
    return [
      ...categoriesItems,
      ...autoFolders
    ].filter(f => f.apps && f.apps.length > 0)
  }, [categorizedApps, categoriesItems, drawerLayout, lockedApps])

  useEffect(() => {
    const rootEl = drawerRootRef.current
    if (!rootEl) return

    const triggerSmoothClose = () => {
      swipeStartPos.current = null
      const sheetEl = drawerSheetRef?.current
      if (sheetEl?.dataset.drawerOpen === 'false') return
      const origin = { kind: 'slide', x: motionOn() ? 1 : 0, y: motionOn() ? 0 : 1 }
      if (sheetEl) settleDrawerSheet(sheetEl, mainRef?.current, { open: false, from: 0, velocity: 420, vh: drawerTravel(origin), origin })
      onNavigateRef.current('home')
    }

    const onTouchStart = (e) => {
      if (
        drawerLayoutRef.current === 'MESH' ||
        e.target.closest('canvas') ||
        e.target.closest('[data-category-bar]') ||
        e.target.closest('[data-folder-window]') ||
        e.target.closest('input') ||
        e.target.closest('select')
      ) {
        swipeStartPos.current = null
        return
      }
      const touch = e.touches ? e.touches[0] : e
      swipeStartPos.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now()
      }
    }

    const onTouchMove = (e) => {
      if (!swipeStartPos.current) return
      const touch = e.touches ? e.touches[0] : e
      if (!touch) return
      const dx = touch.clientX - swipeStartPos.current.x
      const dy = Math.abs(touch.clientY - swipeStartPos.current.y)

      if (dy > 14 && dy > Math.abs(dx)) {
        swipeStartPos.current = null
        return
      }

      if (dx > 50 && dx > dy * 1.5) {
        e.stopPropagation()
        triggerSmoothClose()
      }
    }

    const onTouchEnd = (e) => {
      if (!swipeStartPos.current) return
      const touch = e.changedTouches ? e.changedTouches[0] : (e.touches ? e.touches[0] : e)
      if (!touch) {
        swipeStartPos.current = null
        return
      }
      const dx = touch.clientX - swipeStartPos.current.x
      const dy = Math.abs(touch.clientY - swipeStartPos.current.y)
      const duration = Date.now() - (swipeStartPos.current.time || Date.now())
      const velocity = Math.abs(dx) / Math.max(1, duration)
      swipeStartPos.current = null

      if ((dx > 36 || (dx > 24 && velocity > 0.25)) && dx > dy * 1.4) {
        e.stopPropagation()
        triggerSmoothClose()
      }
    }

    const onTouchCancel = () => { swipeStartPos.current = null }

    rootEl.addEventListener('touchstart', onTouchStart, { passive: true })
    rootEl.addEventListener('touchmove', onTouchMove, { passive: true })
    rootEl.addEventListener('touchend', onTouchEnd, { passive: true })
    rootEl.addEventListener('touchcancel', onTouchCancel, { passive: true })
    return () => {
      rootEl.removeEventListener('touchstart', onTouchStart)
      rootEl.removeEventListener('touchmove', onTouchMove)
      rootEl.removeEventListener('touchend', onTouchEnd)
      rootEl.removeEventListener('touchcancel', onTouchCancel)
    }
  }, [drawerSheetRef, mainRef])

  const newFolder = () => ({ id: Date.now().toString(), name: 'New Folder', apps: [], isFolder: true })
  const handleCreateFolder = () => openFolder(newFolder())

  const handleUpdateFolder = (updatedFolder) => {
    setCustomFolders(prev => {
      const exists = prev.find(f => f.id === updatedFolder.id)
      if (exists) return prev.map(f => f.id === updatedFolder.id ? updatedFolder : f)
      return [...prev, updatedFolder]
    })
  }

  const handleDeleteFolder = (folderId) => {
    setCustomFolders(prev => prev.filter(f => f.id !== folderId))
  }

  const handleAppClick = useCallback((e, app) => {
    if (app.isFolder || app.isIrisFolder) {
      openFolder(app)
      return
    }
    if (activeContextMenuRef.current) {
      setActiveContextMenu(null)
      e.preventDefault()
      e.stopPropagation()
      return
    }
    const isLocked = Array.isArray(lockedApps) && lockedApps.includes(app.packageId)
    if (!isLocked) {
      recordAppLaunch(app.packageId)
    }
    routeAppClick(app, { onNavigate, launchApp, onTriggerChronoLock, lockedApps, isVaultUnlocked })
  }, [onNavigate, recordAppLaunch, onTriggerChronoLock, lockedApps, isVaultUnlocked, setActiveContextMenu, openFolder])

  const handleToggleHomePlacement = useCallback((app) => {
    placeOnHome(app.packageId, !app.isHome)
    setToastText(`${app.label.toUpperCase()} ${app.isHome ? 'REMOVED FROM' : 'ADDED TO'} HOME`)
    setTimeout(() => setActiveContextMenu(null), 250)
  }, [setToastText, setActiveContextMenu])

  const handleClearAllHome = useCallback(() => {
    setInstalledApps(prev => prev.map(a => a.isHome ? { ...a, isHome: false } : a))
    useThemeStore.getState().setHomeScreenFolders([])
    clearHomeLayout()
    setToastText('ALL HOME APPS CLEARED')
  }, [setInstalledApps, setToastText])

  const shownLayout = drawerLayout === 'CATEGORIES' && searchQuery.trim() ? 'GRID' : drawerLayout
  const nativeOn = useNativeDrawerOn()
  useNativeDrawerContent({
    on: nativeOn, sheetRef: drawerRootRef, scrollRef, apps: filteredApps, layout: shownLayout, folders: autoCategoriesItems, allApps: categorizedApps, gridColumns, showAppLabels, drawerIconSize, drawerTextSize, globalIconTheme,
    filterKey: `${searchQuery}|${activeCategory}|${sortBy}|${showHidden}`, onAppClick: handleAppClick, onContextMenu: handleContextMenu, setSearchQuery,
    onEditFolder: (folder) => openFolder(folder || newFolder(), true),
  })

  return (
    <div ref={drawerRootRef} data-no-arc className="relative flex-1 flex flex-col h-full min-h-0 bg-transparent pt-px select-none">
      <div className="absolute inset-x-0 top-0 h-8 rounded-t-[28px] border-t border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] pointer-events-none" />
      <div className="shrink-0 flex justify-center pt-3 pb-1 pointer-events-none">
        <div data-drawer-handle className="w-10 h-1 rounded-full bg-white/25" />
      </div>
      {toastText && <DrawerToast key={toastText} text={toastText} above={nativeOn} />}

      <div data-drawer-header className="shrink-0 pt-3 pb-3 px-margin z-40">
        <div className="max-w-xl mx-auto space-y-3">
          {showDrawerSearch && (
            <div className="glass-surface drawer-search rounded-full px-4 py-2.5 flex items-center gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_8px_24px_rgba(0,0,0,0.28)] focus-within:border-primary-fixed-dim/40 transition-colors">
              <span className="material-symbols-outlined text-primary-fixed-dim">search</span>
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search apps..."
                aria-label="Search installed apps"
                className="bg-transparent border-none outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 w-full text-xs font-mono-data text-on-surface placeholder:text-on-surface-variant/40"
                type="text"
              />
              {searchQuery && (
                <button type="button" aria-label="Clear app search" onClick={() => setSearchQuery('')} className="material-symbols-outlined text-on-surface-variant hover:text-white transition-colors text-sm p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70 rounded">close</button>
              )}
            </div>
          )}

          {!searchQuery && predictedApps.length > 0 && (
            <div data-drawer-row className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <span className="text-[10.5px] font-label-caps text-primary-fixed-dim/70 tracking-wider uppercase shrink-0 pr-1">Suggested</span>
              {predictedApps.map((app) => (
                <button
                  key={app.packageId}
                  type="button"
                  onClick={(e) => handleAppClick(e, app)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/10 border border-white/10 text-[11px] font-mono-data text-white/80 shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70"
                >
                  <span className="truncate max-w-[96px]">{app.label || app.name || app.packageId}</span>
                </button>
              ))}
            </div>
          )}

          <div data-category-bar data-drawer-row className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-[11px] font-label-caps tracking-wider">
            {['ALL', 'COMMUNICATION', 'MEDIA', 'GAMES', 'SYSTEM', 'PRODUCTIVITY', 'FINANCE', 'SHOPPING', 'TRAVEL', 'HEALTH', 'OTHER'].map(cat => {
              const active = activeCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`relative px-3 py-1 rounded-full border transition-colors shrink-0 ${
                    active
                      ? 'text-primary-fixed-dim border-primary-fixed-dim/50 font-bold'
                      : 'border-white/10 text-on-surface-variant/70 hover:text-white hover:border-white/25'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="drawer-active-cat"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-primary-fixed-dim/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] -z-10"
                    />
                  )}
                  {cat}
                </button>
              )
            })}
          </div>


          <div className="flex gap-2 justify-center pt-0.5 flex-wrap items-center">
            {[
              { id: 'GRID', label: 'Grid', icon: 'grid_view' },
              { id: 'MESH', label: 'Mesh', icon: 'hub' },
              { id: 'LIST', label: 'List', icon: 'view_list' },
              { id: 'CATEGORIES', label: 'Folders', icon: 'folder_open' }
            ].map(layout => {
              const active = drawerLayout === layout.id
              return (
                <button
                  key={layout.id}
                  type="button"
                  onClick={() => setDrawerLayout(layout.id)}
                  className={`relative flex items-center gap-1 px-2.5 py-1.5 rounded-full glass-chip border text-[11px] font-bold font-label-caps tracking-wider active:scale-95 transition-colors ${
                    active
                      ? 'text-primary-fixed-dim border-primary-fixed-dim/40'
                      : 'border-white/10 text-on-surface-variant/70 hover:text-white hover:border-white/20'
                  }`}
                  title={layout.label}
                >
                  {active && (
                    <motion.span
                      layoutId="drawer-active-layout"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-primary-fixed-dim/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] -z-10"
                    />
                  )}
                  <span className="material-symbols-outlined text-[13px]">{layout.icon}</span>
                  <span>{layout.label}</span>
                </button>
              )
            })}

            <ThemedSelect
              value={sortBy}
              aria-label="Sort apps"
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-primary-fixed-dim/10 border border-primary-fixed-dim/40 text-primary-fixed-dim text-[11px] font-bold tracking-wider rounded-full px-2.5 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70 font-label-caps cursor-pointer"
            >
              <option value="A-Z" className="bg-[#020617]">SORT: A-Z</option>
              <option value="Z-A" className="bg-[#020617]">SORT: Z-A</option>
              <option value="SIZE" className="bg-[#020617]">SORT: SIZE</option>
              <option value="FREQUENCY" className="bg-[#020617]">SORT: FREQUENCY</option>
            </ThemedSelect>

            <button
              onClick={() => setShowHidden(!showHidden)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg glass-chip border text-[10px] font-bold font-label-caps tracking-widest active:scale-95 transition-all ${
                showHidden
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                  : 'border-outline-variant/30 text-on-surface-variant/50 hover:text-white hover:border-white/10'
              }`}
            >
              <span className="material-symbols-outlined text-[11px]">{showHidden ? 'visibility' : 'visibility_off'}</span>
              <span>HIDDEN</span>
            </button>

            {(hasHomeFolders || hasHomeWidgets || installedApps.some(a => a.isHome)) && (
              <button
                onClick={handleClearAllHome}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg glass-chip border border-error/30 text-error/70 text-[10px] font-bold font-label-caps tracking-widest active:scale-95 transition-all hover:bg-error/10"
              >
                <span className="material-symbols-outlined text-[11px]">remove_circle</span>
                <span>CLEAR HOME</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        data-no-arc
        className="flex-1 min-h-0 px-margin overflow-y-auto pb-20 scroll-container select-none"
      >

      {shownLayout === 'GRID' && !nativeOn && (
        <DrawerGrid
          filteredApps={filteredApps} gridColumns={gridColumns} gridRows={gridRows}
          drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize}
          showAppLabels={showAppLabels}
          globalIconTheme={globalIconTheme} onContextMenu={handleContextMenu} onAppClick={handleAppClick}
          iconShape={iconShape}
        />
      )}

      {shownLayout === 'LIST' && nativeOn && (
        <ListSample drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize} globalIconTheme={globalIconTheme} iconShape={iconShape} />
      )}

      {shownLayout === 'LIST' && !nativeOn && (
        <DrawerList
          filteredApps={filteredApps} drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize}
          globalIconTheme={globalIconTheme}
          onContextMenu={handleContextMenu} onAppClick={handleAppClick}
          iconShape={iconShape}
        />
      )}

      {shownLayout === 'CATEGORIES' && (
        <DrawerCategories
          autoCategoriesItems={autoCategoriesItems} installedApps={categorizedApps}
          drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize}
          globalIconTheme={globalIconTheme}
          onAppClick={handleAppClick} onContextMenu={handleContextMenu} onCreateFolder={handleCreateFolder}
          measured={nativeOn}
        />
      )}

      {shownLayout === 'MESH' && (
        <DrawerMesh
          filteredApps={filteredApps}
          showAppLabels={showAppLabels} drawerIconSize={drawerIconSize}
          drawerTextSize={drawerTextSize}
          globalIconTheme={globalIconTheme}
          activeLetter={activeLetter} setActiveLetter={setActiveLetter}
          onAppClick={handleAppClick} onContextMenu={handleContextMenu}
          isActive={isAppActive}
        />
      )}
      </div>

      <AppContextMenu
        activeContextMenu={activeContextMenu}
        {...menuProps}
        onToggleHomePlacement={handleToggleHomePlacement}
        onLockApp={handleLockApp}
        onTriggerUninstall={handleTriggerUninstall}
        onOpenAppInfo={handleOpenAppInfo}
        onClose={() => setActiveContextMenu(null)}
      />
      <AppMenuDialogs {...dialogProps} />

      {nativeOn && shownLayout === 'CATEGORIES' && <FolderSample theme={globalIconTheme || 'DEFAULT'} />}

      {openFolders.map(({ turn, folder, editing }) => (
        <FolderModal
          key={turn}
          editing={editing}
          folder={folder}
          onClose={() => closeFolder(turn)}
          onUpdateFolder={(updated) => { handleUpdateFolder(updated); closeFolder(turn) }}
          onDeleteFolder={() => { handleDeleteFolder(folder.id); closeFolder(turn) }}
          installedApps={installedApps}
          globalIconTheme={globalIconTheme}
          onTriggerChronoLock={onTriggerChronoLock}
          onTriggerVault={onTriggerVault}
          activePage={null}
          setActivePage={onNavigate}
        />
      ))}
    </div>
  )
}

export default React.memo(Drawer)
