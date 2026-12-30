import React, { useEffect, useCallback, useMemo, useRef, useState } from 'react'
import { isDrawerMoving } from '../utils/drawerSheet'
import useRubberBandOverscroll from '../hooks/useRubberBandOverscroll'
import { launchApp } from '../components/LauncherPlugin'
import HomeGrid, { homeRowHeight } from '../components/HomeGrid'
import HomePager from '../components/HomePager'
import HomeWelcomeHint from '../components/HomeWelcomeHint'

import PinnedContacts from '../components/PinnedContacts'
import { HomeFolderView } from '../components/HomeScreenFolder'
import { useAppContextMenu } from '../hooks/useAppContextMenu'
import AppContextMenu from '../components/AppContextMenu'
import AppMenuDialogs from '../components/AppMenuDialogs'
import HomeWidgetMenu from '../components/HomeWidgetMenu'
import { removeHomeWidget } from '../utils/homeWidgets'
import { setAppWidgetsActive } from '../utils/appWidgets'
import { useHomeLayoutStore } from '../stores/homeLayoutStore'
import HapticFeedback from '../utils/HapticFeedback'
import useHomeArrangement from '../hooks/useHomeArrangement'
import { itemKey } from '../utils/homeLayout'
import { placeOnHome } from '../utils/homePlacement'
import { routeAppClick } from '../utils/appClickRouter'
import { useThemeStore } from '../stores/themeStore'
import PowerSaveManager from '../utils/PowerSaveManager'

export default function Home({
  onNavigate,
  onTriggerChronoLock,
  onTriggerVault,
  isVaultUnlocked,

  // Elevated apps state from App.jsx
  installedApps = [],
  setInstalledApps,

  // App locking
  lockedApps = [],
  onToggleAppLock,

  // App label minimal toggle
  showAppLabels = true,

  // Global Icon Theme
  globalIconTheme = 'DEFAULT',

  // Battery Optimization
  isAppActive = true,

  // Power Save Mode (reactive)
  powerSaveMode: _powerSaveMode
}) {
  const homeScrollRef = useRef(null)
  const [openFolderId, setOpenFolderId] = useState(null)
  const [menuWidgetId, setMenuWidgetId] = useState(null)
  const widgets = useHomeLayoutStore(s => s.widgets)
  const hasWidgets = widgets.length > 0
  const { gridColumns, gridRows, homeIconSize, homeTextSize, layoutStyle, homePages, activeHomePage, setActiveHomePage, homeScreenFolders, iconShape } = useThemeStore()

  const {
    activeContextMenu, setActiveContextMenu,
    toastText, setToastText,
    handleContextMenu,
    handleLockApp,
    handleTriggerUninstall,
    handleOpenAppInfo,
    menuProps, dialogProps
  } = useAppContextMenu({ setInstalledApps, onToggleAppLock })


  useEffect(() => {
    if (hasWidgets) setAppWidgetsActive(isAppActive)
  }, [hasWidgets, isAppActive, _powerSaveMode])

  useEffect(() => {
    const tiltEl = homeScrollRef.current
    if (!tiltEl) return
    if (!isAppActive || PowerSaveManager.shouldDisable('gridAnimations')) {
      tiltEl.style.setProperty('--home-tilt-x', '0deg')
      tiltEl.style.setProperty('--home-tilt-y', '0deg')
      return
    }

    let rafId = null
    let lastTime = 0
    let lastX = 0
    let lastY = 0

    const handleOrientation = (event) => {
      if (document.hidden || isDrawerMoving()) return
      const now = performance.now()
      if (now - lastTime < 50) return

      let x = event.gamma || 0
      let y = (event.beta || 45) - 45
      if (x > 25) x = 25
      if (x < -25) x = -25
      if (y > 25) y = 25
      if (y < -25) y = -25

      if (Math.abs(x - lastX) < 0.8 && Math.abs(y - lastY) < 0.8) return
      lastTime = now
      lastX = x
      lastY = y

      if (rafId) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        tiltEl.style.setProperty('--home-tilt-x', `${(x / 1.5).toFixed(1)}deg`)
        tiltEl.style.setProperty('--home-tilt-y', `${(-y / 1.5).toFixed(1)}deg`)
      })
    }

    const onVisChange = () => {
      if (document.hidden) {
        window.removeEventListener('deviceorientation', handleOrientation)
      } else if (window.DeviceOrientationEvent) {
        window.addEventListener('deviceorientation', handleOrientation, { passive: true })
      }
    }

    if (window.DeviceOrientationEvent && !document.hidden) {
      window.addEventListener('deviceorientation', handleOrientation, { passive: true })
    }
    document.addEventListener('visibilitychange', onVisChange)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('deviceorientation', handleOrientation)
      document.removeEventListener('visibilitychange', onVisChange)
      tiltEl.style.setProperty('--home-tilt-x', '0deg')
      tiltEl.style.setProperty('--home-tilt-y', '0deg')
    }
  }, [isAppActive, _powerSaveMode])

  const handleAppClick = useCallback((e, app) => {
    if (activeContextMenu) {
      setActiveContextMenu(null)
      e.preventDefault()
      e.stopPropagation()
      return
    }

    routeAppClick(app, { onTriggerChronoLock, onTriggerVault, onNavigate, launchApp, lockedApps, isVaultUnlocked })
  }, [activeContextMenu, onTriggerChronoLock, onTriggerVault, onNavigate, lockedApps, isVaultUnlocked, setActiveContextMenu])

  const handleRemoveFromHome = (app) => {
    placeOnHome(app.packageId, false)
    setToastText(`${app.label.toUpperCase()} REMOVED FROM HOME`)
    setTimeout(() => setActiveContextMenu(null), 250)
  }

  const handleTakeOutOfFolder = (app) => {
    placeOnHome(app.packageId, true)
    setToastText(`${app.label.toUpperCase()} IS BACK ON HOME`)
    setActiveContextMenu(null)
  }

  const handleWidgetMenu = useCallback((e, widget) => {
    e.preventDefault()
    HapticFeedback.medium()
    setMenuWidgetId(widget.id)
  }, [])

  const homeGridProps = useMemo(() => ({
    onOpenFolder: setOpenFolderId,
    globalIconTheme,
    showAppLabels,
    homeIconSize,
    homeTextSize,
    gridColumns,
    gridRows,
    iconShape,
    handleAppClick,
    handleContextMenu,
    onWidgetMenu: handleWidgetMenu
  }), [globalIconTheme, showAppLabels, homeIconSize, homeTextSize, gridColumns, gridRows, iconShape, handleAppClick, handleContextMenu, handleWidgetMenu])

  const pageCount = Array.isArray(homePages) ? Math.max(1, homePages.length) : Math.max(1, Number(homePages) || 1)
  const glassOpacity = useThemeStore(s => s.glassOpacity)
  useRubberBandOverscroll(homeScrollRef, true)

  const homeItems = useMemo(() => {
    const visible = installedApps.filter(app => !(Array.isArray(lockedApps) && lockedApps.includes(app.packageId)))
    const byId = new Map(visible.map(app => [app.packageId, app]))
    const folders = homeScreenFolders.map(folder => ({
      folder,
      apps: (folder.apps || []).map(id => byId.get(id)).filter(Boolean)
    })).filter(item => item.apps.length > 0)
    return [...visible.filter(app => app.isHome === true), ...folders, ...widgets.map(widget => ({ widget }))]
  }, [installedApps, lockedApps, homeScreenFolders, widgets])
  const openFolder = homeItems.find(item => item.folder?.id === openFolderId)

  const menuWidget = widgets.find(widget => widget.id === menuWidgetId)
  const closeMenu = useCallback(() => {
    setActiveContextMenu(null)
    setMenuWidgetId(null)
  }, [setActiveContextMenu])
  const { rows: arrangedRows, placements, hint, draggingKey, resizeItem } = useHomeArrangement({
    rootRef: homeScrollRef,
    items: homeItems,
    columns: gridColumns,
    rows: gridRows,
    pages: pageCount,
    bottom: layoutStyle === 'CORE_BOTTOM',
    rowHeight: homeRowHeight(homeIconSize, homeTextSize, showAppLabels),
    activePage: Math.min(activeHomePage, pageCount),
    onTurnPage: setActiveHomePage,
    onDragStart: closeMenu,
    onToast: setToastText,
    lockedApps
  })

  const renderPage = (page) => {
    const perPage = gridColumns * gridRows
    const pageItems = placements
      ? homeItems.filter(item => placements[itemKey(item)]?.p === page)
      : homeItems.slice(page * perPage, page === pageCount - 1 ? undefined : (page + 1) * perPage)
    return (
      <div key={page} className={layoutStyle === 'CORE_BOTTOM' ? 'mt-auto' : 'my-auto'}>
        <HomeGrid {...homeGridProps} gridRows={placements ? arrangedRows : gridRows} items={pageItems} page={page} placements={placements} hint={hint} draggingKey={draggingKey} />
      </div>
    )
  }

  return (
    <div
      ref={homeScrollRef}
      data-home-root
      className="relative flex-1 flex flex-col pt-4 pb-28 px-margin z-10 select-none overflow-y-auto no-scrollbar"
    >

      {toastText && (
        <div className="fixed top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none">
          <div className="glass-surface border border-primary-fixed-dim/40 px-5 py-2.5 rounded-lg flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(var(--primary-rgb),0.4)] animate-in zoom-in-95 bg-[#020617]/95">
            <span className="material-symbols-outlined text-primary-fixed-dim text-xs animate-spin animate-iris-rotate">settings_backup_restore</span>
            <span className="font-mono-data text-[11px] font-bold text-primary-fixed-dim tracking-widest uppercase">
              {toastText}
            </span>
          </div>
        </div>
      )}

      {homeItems.length === 0 && <HomeWelcomeHint />}
      {pageCount > 1 ? (
        <HomePager
          className={layoutStyle === 'CORE_BOTTOM' ? 'mt-auto' : 'my-auto'}
          pages={Array.from({ length: pageCount }, (_, page) => renderPage(page))}
          activePage={activeHomePage}
          onPageChange={setActiveHomePage}
        />
      ) : renderPage(0)}

      <PinnedContacts
        onLaunchApp={(app) => launchApp(app.packageId, app.label)}
        glassOpacity={glassOpacity}
      />

      {openFolder && (
        <HomeFolderView
          key={openFolder.folder.id}
          folder={openFolder.folder}
          apps={openFolder.apps}
          onAppClick={(e, app) => { setOpenFolderId(null); handleAppClick(e, app) }}
          onContextMenu={(e, app) => handleContextMenu(e, app, openFolder.folder.id)}
          onClose={() => setOpenFolderId(null)}
        />
      )}

      <AppContextMenu
        activeContextMenu={activeContextMenu}
        {...menuProps}
        onRemoveFromHome={handleRemoveFromHome}
        onTakeOutOfFolder={handleTakeOutOfFolder}
        onLockApp={handleLockApp}
        onTriggerUninstall={handleTriggerUninstall}
        onOpenAppInfo={handleOpenAppInfo}
        onClose={() => setActiveContextMenu(null)}
      />
      {menuWidget && placements?.[menuWidget.id] && (
        <HomeWidgetMenu
          widget={menuWidget}
          spot={placements[menuWidget.id]}
          columns={gridColumns}
          rows={arrangedRows}
          onResize={(size) => { if (!resizeItem(menuWidget.id, size)) setToastText('NO ROOM FOR THIS SIZE') }}
          onRemove={() => { closeMenu(); removeHomeWidget(menuWidget) }}
          onClose={closeMenu}
        />
      )}
      <AppMenuDialogs {...dialogProps} />
    </div>
  )
}
