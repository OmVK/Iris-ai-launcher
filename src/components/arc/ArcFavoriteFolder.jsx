import { useState, useEffect, useMemo } from 'react'
import useIconSrc from '../../hooks/useIconSrc'
import usePullDown from '../../hooks/usePullDown'
import ArcAppIcon from './ArcAppIcon'
import ArcFavoritePicker from './ArcFavoritePicker'

export default function ArcFavoriteFolder({ installedApps = [], onLaunchApp, onClose, globalIconTheme = 'DEFAULT', iconShape = 'system' }) {
  const iconSrc = useIconSrc(globalIconTheme)
  const [favoriteAppIds, setFavoriteAppIds] = useState(() => {
    try {
      const cached = localStorage.getItem('iris_arc_favorite_apps')
      if (cached) {
        const parsed = JSON.parse(cached)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
      return (installedApps || []).slice(0, 6).map(a => a.packageId || a.id).filter(Boolean)
    } catch {
      return []
    }
  })

  const [folderName, setFolderName] = useState(() => {
    return localStorage.getItem('iris_arc_folder_name') || 'FAVORITE APPS'
  })

  const [isEditingName, setIsEditingName] = useState(false)
  const [tempName, setTempName] = useState(folderName)
  const [isFolderOpen, setIsFolderOpen] = useState(() => {
    try {
      return localStorage.getItem('iris_arc_folder_open') === 'true'
    } catch {
      return false
    }
  })
  const [isManaging, setIsManaging] = useState(false)
  const [isPickerOpen, setIsPickerOpen] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem('iris_arc_folder_open', String(isFolderOpen))
    } catch {}
  }, [isFolderOpen])

  useEffect(() => {
    if (favoriteAppIds && favoriteAppIds.length > 0) {
      localStorage.setItem('iris_arc_favorite_apps', JSON.stringify(favoriteAppIds))
    }
  }, [favoriteAppIds])

  useEffect(() => {
    localStorage.setItem('iris_arc_folder_name', folderName)
  }, [folderName])

  const { rootRef, clipRef, panelRef, handlers, toggle } = usePullDown({ open: isFolderOpen, onOpenChange: setIsFolderOpen })

  // Derive favorite apps with guaranteed fallback from installedApps
  const favoriteApps = useMemo(() => {
    const list = Array.isArray(installedApps) && installedApps.length > 0 ? installedApps : []
    if (list.length === 0) return []

    // If user has chosen favorite IDs, match them
    if (favoriteAppIds && favoriteAppIds.length > 0) {
      const matched = favoriteAppIds
        .map(id => list.find(a => (a.packageId === id || a.id === id)))
        .filter(Boolean)
      if (matched.length > 0) return matched
    }

    // Default fallback: pick pinned home apps first, then other apps
    const homeApps = list.filter(a => a.isHome)
    const otherApps = list.filter(a => !a.isHome)
    return [...homeApps, ...otherApps].slice(0, 8)
  }, [favoriteAppIds, installedApps])

  // Sync back defaults to state if state was empty but favoriteApps found apps
  useEffect(() => {
    if ((!favoriteAppIds || favoriteAppIds.length === 0) && favoriteApps.length > 0) {
      setFavoriteAppIds(favoriteApps.map(a => a.packageId || a.id).filter(Boolean))
    }
  }, [favoriteApps, favoriteAppIds])

  const handleToggleFavorite = (packageId) => {
    setFavoriteAppIds(prev => {
      if (prev.includes(packageId)) {
        return prev.filter(id => id !== packageId)
      } else {
        return [...prev, packageId]
      }
    })
  }

  const handleRemoveFavorite = (e, packageId) => {
    e.stopPropagation()
    setFavoriteAppIds(prev => prev.filter(id => id !== packageId))
  }

  const saveFolderName = () => {
    if (tempName.trim()) {
      setFolderName(tempName.trim())
    }
    setIsEditingName(false)
  }

  return (
    <div ref={rootRef} className="arc-folder relative shrink-0">
      {/* Folder Header - Tapping anywhere toggles expand / collapse */}
      <div 
        {...handlers}
        onClick={toggle}
        className="arc-folder-header glass-surface arc-glass flex items-center justify-between px-3.5 py-2.5 cursor-pointer select-none touch-none"
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className="material-symbols-outlined text-primary-fixed text-base flex-shrink-0">folder_special</span>
          
          {isEditingName ? (
            <div className="flex items-center gap-1.5 flex-1 max-w-[200px]" onClick={e => e.stopPropagation()}>
              <input
                type="text"
                value={tempName}
                onChange={e => setTempName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') saveFolderName() }}
                onBlur={saveFolderName}
                autoFocus
                className="bg-black/60 border border-primary-fixed/40 rounded px-2 py-0.5 text-xs text-primary-fixed font-mono-data focus:outline-none w-full"
              />
              <button onClick={saveFolderName} className="text-primary-fixed hover:text-white p-0.5">
                <span className="material-symbols-outlined text-xs">check</span>
              </button>
            </div>
          ) : (
            <div 
              onClick={(e) => { e.stopPropagation(); setTempName(folderName); setIsEditingName(true) }}
              className="flex items-center gap-1.5 cursor-pointer group truncate"
              title="Tap to rename folder"
            >
              <span className="text-xs font-bold font-mono-data text-white/90 uppercase truncate group-hover:text-primary-fixed transition-colors">
                {folderName}
              </span>
              <span className="material-symbols-outlined text-[10px] text-white/30 group-hover:text-primary-fixed/70 opacity-0 group-hover:opacity-100 transition-opacity">
                edit
              </span>
            </div>
          )}

          <span className="text-[10.5px] font-mono text-primary-fixed/60 bg-primary-fixed/10 px-1.5 py-0.5 rounded border border-primary-fixed/20 flex-shrink-0">
            {favoriteApps.length}
          </span>

          {/* Mini preview when collapsed */}
          {!isFolderOpen && favoriteApps.length > 0 && (
            <div className="flex items-center -space-x-1.5 overflow-hidden pl-1 flex-shrink-0">
              {favoriteApps.slice(0, 3).map(app => (
                <div key={app.packageId || app.id} className="w-4 h-4 rounded-full border border-black/60 overflow-hidden bg-black/40 flex-shrink-0">
                  {app.icon && typeof app.icon === 'string' && (app.icon.startsWith('data:') || app.icon.startsWith('http') || app.icon.startsWith('/')) ? (
                    <img src={iconSrc(app.icon)} alt="" className="w-full h-full object-contain" />
                  ) : (
                    <span className="material-symbols-outlined text-[10px] text-primary-fixed">apps</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {!isFolderOpen && (
            <span className="text-[10px] font-mono text-white/35 hidden sm:inline tracking-wider truncate">
              (PULL DOWN TO EXPAND)
            </span>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
          <button
            onClick={() => setIsPickerOpen(true)}
            className="tap-target flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-mono text-primary-fixed bg-primary-fixed/10 hover:bg-primary-fixed/20 border border-primary-fixed/30 transition-all active:scale-95"
            title="Add Apps to Folder"
          >
            <span className="material-symbols-outlined text-xs">add</span>
            <span>ADD</span>
          </button>

          <button
            onClick={() => setIsManaging(!isManaging)}
            className={`tap-target p-1 rounded-lg text-xs transition-all ${
              isManaging
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'text-white/50 hover:text-white hover:bg-white/5'
            }`}
            title={isManaging ? 'Done Organizing' : 'Manage / Remove Apps'}
          >
            <span className="material-symbols-outlined text-sm">{isManaging ? 'done' : 'tune'}</span>
          </button>

          <button
            onClick={toggle}
            aria-expanded={isFolderOpen}
            className="p-1.5 text-primary-fixed/80 hover:text-primary-fixed rounded-lg hover:bg-white/10 transition-all flex items-center justify-center active:scale-95"
            title={isFolderOpen ? 'Collapse Folder' : 'Pull Down Favorite Apps'}
          >
            <span 
              className="material-symbols-outlined text-lg transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]" 
              style={{ transform: isFolderOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
            >
              expand_more
            </span>
          </button>
        </div>
      </div>

      <div ref={clipRef} className="arc-folder-clip">
        <div ref={panelRef} className="arc-folder-panel glass-surface arc-glass">
            {favoriteApps.length === 0 ? (
              <div 
                onClick={() => setIsPickerOpen(true)}
                className="border-2 border-dashed border-white/10 hover:border-primary-fixed/40 rounded-xl p-4 flex flex-col items-center justify-center gap-1 cursor-pointer group transition-all"
              >
                <span className="material-symbols-outlined text-primary-fixed/50 text-2xl group-hover:scale-110 transition-transform">add_circle</span>
                <span className="text-[11px] font-mono text-white/50 group-hover:text-primary-fixed tracking-wider uppercase">Tap to add your favorite apps</span>
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                {favoriteApps.map(app => {
                  const appId = app.packageId || app.id
                  return (
                    <div
                      key={appId}
                      onClick={() => {
                        if (isManaging) {
                          handleToggleFavorite(appId)
                        } else {
                          onLaunchApp(app)
                          onClose()
                        }
                      }}
                      className="relative flex flex-col items-center gap-1.5 p-2 rounded-xl bg-white/[0.02] hover:bg-white/[0.08] active:bg-primary-fixed/20 border border-white/5 hover:border-primary-fixed/30 cursor-pointer transition-all active:scale-95 group select-none"
                    >
                      {/* Delete Badge in Manage Mode */}
                      {isManaging && (
                        <button
                          onClick={(e) => handleRemoveFavorite(e, appId)}
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg border border-white/20 z-10 animate-in zoom-in-50 duration-150"
                          title="Remove from favorites"
                        >
                          <span className="material-symbols-outlined text-[11px] font-bold">close</span>
                        </button>
                      )}

                      {/* App Icon */}
                      <div className="w-10 h-10 flex items-center justify-center">
                        <ArcAppIcon
                          icon={app.icon}
                          label={app.label || app.name}
                          size={38}
                          iconTheme={globalIconTheme}
                          iconShape={iconShape}
                        />
                      </div>

                      {/* App Label */}
                      <span className="text-[10.5px] font-mono-data text-white/80 group-hover:text-primary-fixed truncate max-w-full text-center tracking-tight">
                        {app.label || app.name || 'App'}
                      </span>
                    </div>
                  )
                })}

                {/* Add Button Tile */}
                <button
                  onClick={() => setIsPickerOpen(true)}
                  className="flex flex-col items-center justify-center gap-1.5 p-2 rounded-xl border border-dashed border-white/10 hover:border-primary-fixed/40 bg-white/[0.01] hover:bg-white/[0.05] text-white/40 hover:text-primary-fixed transition-all cursor-pointer min-h-[64px]"
                  title="Add more apps"
                >
                  <span className="material-symbols-outlined text-base">add</span>
                  <span className="text-[10px] font-mono uppercase tracking-wider">ADD</span>
                </button>
              </div>
            )}
        </div>
      </div>

      {isPickerOpen && (
        <ArcFavoritePicker
          installedApps={installedApps}
          favoriteAppIds={favoriteAppIds}
          onToggle={handleToggleFavorite}
          onClose={() => setIsPickerOpen(false)}
          globalIconTheme={globalIconTheme}
          iconShape={iconShape}
        />
      )}
    </div>
  )
}
