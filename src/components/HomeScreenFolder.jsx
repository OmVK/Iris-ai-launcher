import { useState } from 'react'
import useSurfaceMotion from '../hooks/useSurfaceMotion'
import { useThemeStore } from '../stores/themeStore'
import { renameFolder } from '../utils/homeFolders'
import { deleteFolder } from '../utils/homePlacement'
import AppGlyph from './AppGlyph'
import NotificationDot from './NotificationDot'
import Overlay from './Overlay'

export function HomeFolderTile({ folder, apps, iconPixel, fontPixel, shapeStyle, theme, showLabel, onOpen, style }) {
  return (
    <button
      type="button"
      data-home-folder={folder.id}
      data-home-key={folder.id}
      style={style}
      aria-label={`Folder ${folder.name}, ${apps.length} apps`}
      onClick={(e) => { e.stopPropagation(); onOpen(folder.id) }}
      className="spring-press flex flex-col items-center gap-1.5 select-none relative pointer-events-auto min-w-0"
    >
      <div className="relative">
        <div style={{ ...shapeStyle, width: iconPixel, height: iconPixel }} className={`flex items-center justify-center border glass-icon-container icon-theme-${theme.toLowerCase()}`}>
          <div className="grid grid-cols-2 grid-rows-2 gap-px w-[74%] h-[74%]">
            {apps.slice(0, 4).map(app => (
              <div key={app.packageId} className="flex items-center justify-center min-w-0 min-h-0 overflow-hidden">
                <AppGlyph app={app} theme={theme} symbolSize={`${iconPixel * 0.3}px`} />
              </div>
            ))}
          </div>
        </div>
        <NotificationDot packageIds={apps.map(app => app.packageId)} />
      </div>
      {showLabel && (
        <span style={{ fontSize: `${fontPixel}px` }} className="font-label-caps tracking-normal uppercase text-center truncate w-full px-0.5 text-on-surface-variant/70">
          {folder.name}
        </span>
      )}
    </button>
  )
}

export function HomeFolderView({ folder, apps, onAppClick, onContextMenu, onClose }) {
  const [name, setName] = useState(folder.name)
  const theme = useThemeStore(s => s.globalIconTheme) || 'DEFAULT'
  const setHomeScreenFolders = useThemeStore(s => s.setHomeScreenFolders)

  const saveName = () => {
    if (!name.trim()) setName(folder.name)
    else if (name !== folder.name) setHomeScreenFolders(folders => renameFolder(folders, folder.id, name))
  }

  const { ref, scrimRef, close: shrink } = useSurfaceMotion()
  const close = () => { saveName(); shrink(onClose) }

  return (
    <Overlay onClose={close} dimRef={scrimRef}>
      <div ref={ref} role="dialog" aria-label={`Folder ${folder.name}`} className="absolute left-6 right-6 mx-auto top-[20vh] max-w-sm bg-[#020617]/95 border border-primary-fixed-dim/40 rounded-2xl p-4 font-mono-data shadow-[0_0_25px_rgba(var(--primary-rgb),0.35)]">
        <div className="flex items-center gap-2 mb-4">
          <input
            aria-label="Folder name"
            value={name}
            maxLength={30}
            onChange={e => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
            className="flex-1 min-w-0 bg-transparent border-b border-white/10 focus:border-primary-fixed-dim outline-none text-sm font-bold text-primary-fixed-dim py-1"
          />
          <button type="button" aria-label="Close folder" onClick={close} className="p-1 text-on-surface-variant">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>
        <div className="grid grid-cols-4 gap-3 max-h-[42vh] overflow-y-auto pt-1.5 pr-1.5">
          {apps.map(app => (
            <button key={app.packageId} type="button" onClick={(e) => onAppClick(e, app)} onContextMenu={(e) => onContextMenu(e, app)} className="app-icon-item spring-press flex flex-col items-center gap-1 min-w-0 select-none">
              <div className="relative">
                <div className={`w-12 h-12 flex items-center justify-center rounded-xl border glass-icon-container icon-theme-${theme.toLowerCase()}`}>
                  <AppGlyph app={app} theme={theme} />
                </div>
                <NotificationDot packageIds={[app.packageId]} />
              </div>
              <span className="text-[10px] text-on-surface-variant truncate w-full text-center">{app.label}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => { onClose(); deleteFolder(folder) }} className="mt-4 text-[11px] text-error/80 py-1">
          Remove folder and keep its apps on Home
        </button>
      </div>
    </Overlay>
  )
}
