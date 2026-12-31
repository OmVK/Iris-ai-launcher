import React, { memo, useEffect, useCallback, useMemo, useRef, useState } from 'react'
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
import FreeWidgets from '../components/FreeWidgets'
import WidgetActions from '../components/WidgetActions'
import { setAppWidgetsActive } from '../utils/appWidgets'
import { isPageWidget, useHomeLayoutStore } from '../stores/homeLayoutStore'
import useHomeArrangement from '../hooks/useHomeArrangement'
import { itemKey } from '../utils/homeLayout'
import { placeOnHome } from '../utils/homePlacement'
import { routeAppClick } from '../utils/appClickRouter'
import { useThemeStore } from '../stores/themeStore'

function Home({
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
  const [folderTurn, setFolderTurn] = useState(0)
  const showFolder = useCallback((id) => {
    setOpenFolderId(id)
    setFolderTurn(turn => turn + 1)
  }, [])
  const hasWidgets = useHomeLayoutStore(s => s.widgets.some(w => !isPageWidget(w)))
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
    setAppWidgetsActive('home', hasWidgets && isAppActive)
  }, [hasWidgets, isAppActive, _powerSaveMode])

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

  const homeGridProps = useMemo(() => ({
    onOpenFolder: showFolder,
    globalIconTheme,
    showAppLabels,
    homeIconSize,
    homeTextSize,
    gridColumns,
    gridRows,
    iconShape,
    handleAppClick,
    handleContextMenu
  }), [showFolder, globalIconTheme, showAppLabels, homeIconSize, homeTextSize, gridColumns, gridRows, iconShape, handleAppClick, handleContextMenu])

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
    return [...visible.filter(app => app.isHome === true), ...folders]
  }, [installedApps, lockedApps, homeScreenFolders])
  const openFolder = homeItems.find(item => item.folder?.id === openFolderId)

  const { rows: arrangedRows, placements, hint, draggingKey, free, topInset, areaHeight } = useHomeArrangement({
    rootRef: homeScrollRef,
    items: homeItems,
    columns: gridColumns,
    rows: gridRows,
    pages: pageCount,
    bottom: layoutStyle === 'CORE_BOTTOM',
    rowHeight: homeRowHeight(homeIconSize, homeTextSize, showAppLabels),
    activePage: Math.min(activeHomePage, pageCount),
    onTurnPage: setActiveHomePage,
    active: isAppActive,
    onDragStart: () => setActiveContextMenu(null),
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
        <HomeGrid {...homeGridProps} gridRows={placements ? arrangedRows : gridRows} items={pageItems} page={page} placements={placements} hint={hint} draggingKey={draggingKey} frame={placements ? { marginTop: topInset, minHeight: areaHeight } : undefined}>
          <FreeWidgets free={free} page={page} />
        </HomeGrid>
      </div>
    )
  }

  return (
    <div
      ref={homeScrollRef}
      data-widget-root
      className="relative flex-1 flex flex-col pt-4 pb-28 z-10 select-none overflow-x-hidden overflow-y-auto no-scrollbar"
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

      {homeItems.length === 0 && !hasWidgets && <HomeWelcomeHint />}
      {pageCount > 1 ? (
        <HomePager
          className={layoutStyle === 'CORE_BOTTOM' ? 'mt-auto' : 'my-auto'}
          pages={Array.from({ length: pageCount }, (_, page) => renderPage(page))}
          activePage={activeHomePage}
          onPageChange={setActiveHomePage}
        />
      ) : renderPage(0)}

      <div className="px-margin">
        <PinnedContacts
          onLaunchApp={(app) => launchApp(app.packageId, app.label)}
          glassOpacity={glassOpacity}
        />
      </div>

      {openFolder && (
        <HomeFolderView
          key={`${openFolder.folder.id}:${folderTurn}`}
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
      {free.selected && !free.preview && <WidgetActions widget={free.selected} onClose={() => free.select(null)} />}
      <AppMenuDialogs {...dialogProps} />
    </div>
  )
}

export default memo(Home)
