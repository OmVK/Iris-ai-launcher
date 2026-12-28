import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { motion } from 'motion/react'
import FolderModal from '../components/FolderModal'
import { useAppContextMenu } from '../hooks/useAppContextMenu'
import AppContextMenu from '../components/AppContextMenu'
import DrawerGrid from '../components/drawer/DrawerGrid'
import DrawerList from '../components/drawer/DrawerList'
import DrawerCategories from '../components/drawer/DrawerCategories'
import DrawerMesh from '../components/drawer/DrawerMesh'
import { launchApp } from '../components/LauncherPlugin'
import { routeAppClick } from '../utils/appClickRouter'
import { getPredictedApps } from '../utils/predictiveRanker'
import { useThemeStore } from '../stores/themeStore'
import { useAppsStore } from '../stores/appsStore'
import { animateSpring, SPRING_PRESETS } from '../utils/springPhysics'
import useRubberBandOverscroll from '../hooks/useRubberBandOverscroll'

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

export default function Drawer({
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
  isDrawerOpen = false,
  isAppActive = true,
}) {
  const { gridColumns, gridRows, showAppLabels, showDrawerSearch, globalIconTheme, drawerIconSize, drawerTextSize, drawerLayout, setDrawerLayout, iconShape } = useThemeStore()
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

      const matchesSearch = !q || 
        app.label.toLowerCase().includes(q) ||
        app.packageId.toLowerCase().includes(q)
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

  const [activeFolder, setActiveFolder] = useState(null)
  const [customFolders, setCustomFolders] = useState(() => {
    try {
      const cached = localStorage.getItem('iris_custom_folders')
      return cached ? JSON.parse(cached) : []
    } catch (e) { return [] }
  })

  const {
    activeContextMenu, setActiveContextMenu,
    toastText, setToastText,
    handleContextMenu,
    handleLockApp,
    handleTriggerUninstall,
    handleOpenAppInfo
  } = useAppContextMenu({ setInstalledApps, onToggleAppLock })

  useEffect(() => { activeContextMenuRef.current = activeContextMenu }, [activeContextMenu])

  const swipeStartPos = useRef(null)
  const activeContextMenuRef = useRef(null)
  const drawerRootRef = useRef(null)
  const scrollRef = useRef(null)
  useRubberBandOverscroll(scrollRef, drawerLayout !== 'MESH')
  const scrollTimerRef = useRef(null)
  const drawerLayoutRef = useRef(drawerLayout)
  drawerLayoutRef.current = drawerLayout
  const onNavigateRef = useRef(onNavigate)
  onNavigateRef.current = onNavigate

  useEffect(() => { localStorage.setItem('iris_custom_folders', JSON.stringify(customFolders)) }, [customFolders])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = () => {
      el.classList.add('scrolling')
      clearTimeout(scrollTimerRef.current)
      scrollTimerRef.current = setTimeout(() => el.classList.remove('scrolling'), 150)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => { el.removeEventListener('scroll', onScroll); clearTimeout(scrollTimerRef.current) }
  }, [])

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
    const sheetNode = drawerSheetRef?.current
    if (!rootEl) return

    let cancelCloseSpring = null
    const stopCloseSpring = () => {
      if (cancelCloseSpring) {
        cancelCloseSpring()
        cancelCloseSpring = null
      }
      if (typeof window !== 'undefined' && window.__irisCancelDrawerClose === stopCloseSpring) {
        window.__irisCancelDrawerClose = null
      }
    }
    const triggerSmoothClose = () => {
      if (cancelCloseSpring) return
      swipeStartPos.current = null
      const sheetEl = drawerSheetRef?.current
      const mainEl = mainRef?.current
      const vh = window.innerHeight || 800
      if (!sheetEl) {
        onNavigateRef.current('home')
        return
      }
      sheetEl.dataset.drawerOpen = 'false'
      sheetEl.style.transition = 'none'
      sheetEl.style.transformOrigin = 'bottom center'
      sheetEl.style.pointerEvents = 'none'
      if (mainEl) {
        mainEl.dataset.fadedOnSwipe = 'false'
        mainEl.style.transition = 'none'
        mainEl.style.pointerEvents = 'auto'
      }
      let closedSync = false
      if (typeof window !== 'undefined') {
        window.__irisCancelDrawerClose = stopCloseSpring
      }
      const stop = animateSpring({
        from: 0,
        to: vh,
        velocity: 420,
        ...SPRING_PRESETS.genie,
        onUpdate: (y) => {
          if (sheetEl.dataset.drawerOpen === 'true') {
            stopCloseSpring()
            return
          }
          const clamped = Math.max(0, Math.min(vh, y))
          const p = Math.max(0, Math.min(1, 1 - clamped / vh))
          const sx = 0.9 + p * 0.1
          const sy = 0.92 + p * 0.08
          sheetEl.style.transform = `translate3d(0, ${clamped.toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`
          if (mainEl) {
            const ms = 0.94 + (1 - p) * 0.06
            mainEl.style.transform = `scale3d(${ms.toFixed(4)}, ${ms.toFixed(4)}, 1)`
            mainEl.style.opacity = Math.max(0, 1 - p).toFixed(3)
          }
        },
        onComplete: () => {
          closedSync = true
          if (sheetEl.dataset.drawerOpen === 'true') {
            cancelCloseSpring = null
            if (typeof window !== 'undefined' && window.__irisCancelDrawerClose === stopCloseSpring) {
              window.__irisCancelDrawerClose = null
            }
            return
          }
          sheetEl.style.transform = 'translate3d(0, 100%, 0)'
          sheetEl.style.transformOrigin = ''
          if (mainEl) {
            mainEl.style.transform = ''
            mainEl.style.opacity = '1'
          }
          cancelCloseSpring = null
          if (typeof window !== 'undefined' && window.__irisCancelDrawerClose === stopCloseSpring) {
            window.__irisCancelDrawerClose = null
          }
          onNavigateRef.current('home')
        },
      })
      if (!closedSync) {
        cancelCloseSpring = stop
      }
    }

    const onTouchStart = (e) => {
      if (
        drawerLayoutRef.current === 'MESH' ||
        e.target.closest('canvas') ||
        e.target.closest('[data-category-bar]') ||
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

    rootEl.addEventListener('touchstart', onTouchStart, { passive: true })
    rootEl.addEventListener('touchmove', onTouchMove, { passive: true })
    rootEl.addEventListener('touchend', onTouchEnd, { passive: true })
    rootEl.addEventListener('touchcancel', onTouchEnd, { passive: true })
    return () => {
      stopCloseSpring()
      if (sheetNode) {
        sheetNode.style.transformOrigin = ''
      }
      rootEl.removeEventListener('touchstart', onTouchStart)
      rootEl.removeEventListener('touchmove', onTouchMove)
      rootEl.removeEventListener('touchend', onTouchEnd)
      rootEl.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [drawerSheetRef, mainRef])

  const handleCreateFolder = () => {
    setActiveFolder({ id: Date.now().toString(), name: 'New Folder', apps: [], isFolder: true })
  }

  const handleUpdateFolder = (updatedFolder) => {
    setCustomFolders(prev => {
      const exists = prev.find(f => f.id === updatedFolder.id)
      if (exists) return prev.map(f => f.id === updatedFolder.id ? updatedFolder : f)
      return [...prev, updatedFolder]
    })
    setActiveFolder(null)
  }

  const handleDeleteFolder = (folderId) => {
    setCustomFolders(prev => prev.filter(f => f.id !== folderId))
    setActiveFolder(null)
  }

  const handleAppClick = useCallback((e, app) => {
    if (app.isFolder || app.isIrisFolder) {
      setActiveFolder(app)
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
  }, [onNavigate, recordAppLaunch, onTriggerChronoLock, lockedApps, isVaultUnlocked, setActiveContextMenu])

  const handleToggleHomePlacement = useCallback((app) => {
    setInstalledApps(prev => prev.map(a =>
      a.packageId === app.packageId ? { ...a, isHome: !a.isHome } : a
    ))
    setToastText(`${app.label.toUpperCase()} ${app.isHome ? 'REMOVED FROM' : 'ADDED TO'} HOME`)
    setTimeout(() => setActiveContextMenu(null), 250)
  }, [setInstalledApps, setToastText, setActiveContextMenu])

  const handleClearAllHome = useCallback(() => {
    setInstalledApps(prev => prev.map(a => a.isHome ? { ...a, isHome: false } : a))
    setToastText('ALL HOME APPS CLEARED')
  }, [setInstalledApps, setToastText])

  return (
    <div ref={drawerRootRef} data-no-arc className="relative flex-1 flex flex-col h-[100lvh] min-h-0 overflow-hidden bg-[#020617]/75 rounded-t-[28px] border-t border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] select-none">
      <div className="shrink-0 flex justify-center pt-3 pb-1 pointer-events-none">
        <div className="w-10 h-1 rounded-full bg-white/25" />
      </div>
      {toastText && (
        <div role="status" aria-live="polite" className="fixed top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none">
          <div className="glass-surface border border-primary-fixed-dim/40 px-5 py-2.5 rounded-lg flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(var(--primary-rgb),0.4)] animate-in zoom-in-95 duration-200 bg-[#020617]/95">
            <span className="material-symbols-outlined text-primary-fixed-dim text-xs animate-spin animate-iris-rotate">settings_backup_restore</span>
            <span className="font-mono-data text-[10px] font-bold text-primary-fixed-dim tracking-widest uppercase">{toastText}</span>
          </div>
        </div>
      )}

      <div className="shrink-0 pt-3 pb-3 px-margin z-40">
        <div className="max-w-xl mx-auto space-y-3">
          {showDrawerSearch && (
            <div className="glass-surface rounded-full px-4 py-2.5 flex items-center gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_8px_24px_rgba(0,0,0,0.28)] focus-within:border-primary-fixed-dim/40 transition-colors">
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
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <span className="text-[9px] font-label-caps text-primary-fixed-dim/70 tracking-wider uppercase shrink-0 pr-1">Suggested</span>
              {predictedApps.map((app) => (
                <button
                  key={app.packageId}
                  type="button"
                  onClick={(e) => handleAppClick(e, app)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/10 border border-white/10 text-[10px] font-mono-data text-white/80 shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70"
                >
                  <span className="truncate max-w-[96px]">{app.label || app.name || app.packageId}</span>
                </button>
              ))}
            </div>
          )}

          <div data-category-bar className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-[10px] font-label-caps tracking-wider">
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
                  className={`relative flex items-center gap-1 px-2.5 py-1.5 rounded-full glass-chip border text-[10px] font-bold font-label-caps tracking-wider active:scale-95 transition-colors ${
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

            <select
              value={sortBy}
              aria-label="Sort apps"
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-primary-fixed-dim/10 border border-primary-fixed-dim/40 text-primary-fixed-dim text-[10px] font-bold tracking-wider rounded-full px-2.5 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70 font-label-caps cursor-pointer"
            >
              <option value="A-Z" className="bg-[#020617]">SORT: A-Z</option>
              <option value="Z-A" className="bg-[#020617]">SORT: Z-A</option>
              <option value="SIZE" className="bg-[#020617]">SORT: SIZE</option>
              <option value="FREQUENCY" className="bg-[#020617]">SORT: FREQUENCY</option>
            </select>

            <button
              onClick={() => setShowHidden(!showHidden)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg glass-chip border text-[8px] font-bold font-label-caps tracking-widest active:scale-95 transition-all ${
                showHidden
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                  : 'border-outline-variant/30 text-on-surface-variant/50 hover:text-white hover:border-white/10'
              }`}
            >
              <span className="material-symbols-outlined text-[11px]">{showHidden ? 'visibility' : 'visibility_off'}</span>
              <span>HIDDEN</span>
            </button>

            {installedApps.some(a => a.isHome) && (
              <button
                onClick={handleClearAllHome}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg glass-chip border border-error/30 text-error/70 text-[8px] font-bold font-label-caps tracking-widest active:scale-95 transition-all hover:bg-error/10"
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

      {drawerLayout === 'GRID' && (
        <DrawerGrid
          filteredApps={filteredApps} gridColumns={gridColumns} gridRows={gridRows}
          drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize}
          showAppLabels={showAppLabels}
          globalIconTheme={globalIconTheme} onContextMenu={handleContextMenu} onAppClick={handleAppClick}
          iconShape={iconShape}
        />
      )}

      {drawerLayout === 'LIST' && (
        <DrawerList
          filteredApps={filteredApps} drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize}
          globalIconTheme={globalIconTheme}
          onContextMenu={handleContextMenu} onAppClick={handleAppClick}
          iconShape={iconShape}
        />
      )}

      {drawerLayout === 'CATEGORIES' && (
        <DrawerCategories
          autoCategoriesItems={autoCategoriesItems} installedApps={categorizedApps}
          drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize}
          globalIconTheme={globalIconTheme}
          onAppClick={handleAppClick} onContextMenu={handleContextMenu} onCreateFolder={handleCreateFolder}
        />
      )}

      {drawerLayout === 'MESH' && (
        <DrawerMesh
          filteredApps={filteredApps}
          showAppLabels={showAppLabels} drawerIconSize={drawerIconSize}
          drawerTextSize={drawerTextSize}
          globalIconTheme={globalIconTheme}
          activeLetter={activeLetter} setActiveLetter={setActiveLetter}
          onAppClick={handleAppClick} onContextMenu={handleContextMenu}
          isActive={isDrawerOpen && isAppActive}
        />
      )}
      </div>

      <AppContextMenu
        activeContextMenu={activeContextMenu}
        onToggleHomePlacement={handleToggleHomePlacement}
        onLockApp={handleLockApp}
        onTriggerUninstall={handleTriggerUninstall}
        onOpenAppInfo={handleOpenAppInfo}
        onClose={() => setActiveContextMenu(null)}
      />

      {activeFolder && (
        <FolderModal
          folder={activeFolder}
          onClose={() => setActiveFolder(null)}
          onUpdateFolder={handleUpdateFolder}
          onDeleteFolder={() => handleDeleteFolder(activeFolder.id)}
          installedApps={installedApps}
          globalIconTheme={globalIconTheme}
          onTriggerChronoLock={onTriggerChronoLock}
          onTriggerVault={onTriggerVault}
          activePage={null}
          setActivePage={onNavigate}
        />
      )}
    </div>
  )
}
