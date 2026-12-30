import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { appMatchesQuery } from '../../utils/appNames'
import ArcAppIcon from './ArcAppIcon'

export default function ArcFavoritePicker({ installedApps, favoriteAppIds, onToggle, onClose, globalIconTheme, iconShape }) {
  const [pickerSearch, setPickerSearch] = useState('')

  const filteredInstalledApps = useMemo(() => {
    if (!pickerSearch.trim()) return installedApps
    const q = pickerSearch.toLowerCase()
    return installedApps.filter(a => appMatchesQuery(a, q))
  }, [installedApps, pickerSearch])

  return createPortal(
      <div
        data-arc-modal="true"
        onTouchStart={e => e.stopPropagation()}
        onTouchMove={e => e.stopPropagation()}
        onTouchEnd={e => e.stopPropagation()}
        className="fixed inset-0 z-[10050] flex items-center justify-center px-4 py-10"
      >
        <div className="absolute inset-0 bg-black/80 backdrop-blur-md animate-in fade-in duration-150" onClick={() => onClose()} />
        <div className="relative glass-surface border border-primary-fixed/40 rounded-2xl p-4 w-full max-w-md max-h-[82dvh] flex flex-col gap-3 z-10 bg-[#070b14]/95 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary-fixed text-base">apps</span>
              <span className="text-xs font-mono-data font-bold text-white uppercase tracking-wider">SELECT FAVORITE APPS</span>
            </div>
            <button onClick={() => onClose()} className="text-white/40 hover:text-white p-1">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>

          <div className="flex items-center gap-2 bg-black/50 border border-white/10 rounded-xl px-3 py-1.5 shrink-0">
            <span className="material-symbols-outlined text-white/40 text-sm">search</span>
            <input
              type="text"
              value={pickerSearch}
              onChange={e => setPickerSearch(e.target.value)}
              placeholder="Search installed apps..."
              className="bg-transparent border-none text-xs text-white placeholder:text-white/30 focus:outline-none w-full font-mono-data"
            />
            {pickerSearch && (
              <button onClick={() => setPickerSearch('')} className="text-white/40 hover:text-white">
                <span className="material-symbols-outlined text-xs">close</span>
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto py-1 space-y-1 pr-1 scroll-container">
            {filteredInstalledApps.map(app => {
              const appId = app.packageId || app.id
              const isSelected = favoriteAppIds.includes(appId)
              return (
                <div
                  key={appId}
                  onClick={() => onToggle(appId)}
                  className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-primary-fixed/15 border-primary-fixed/40 text-primary-fixed'
                      : 'bg-white/[0.02] border-white/5 text-white/70 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ArcAppIcon
                      icon={app.icon}
                      label={app.label || app.name}
                      size={28}
                      iconTheme={globalIconTheme}
                      iconShape={iconShape}
                    />
                    <div className="truncate">
                      <p className="text-xs font-mono-data font-semibold truncate">{app.label || app.name || appId}</p>
                      <p className="text-[10px] font-mono text-white/30 truncate">{appId}</p>
                    </div>
                  </div>

                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all flex-shrink-0 ${
                    isSelected ? 'bg-primary-fixed border-primary-fixed text-black' : 'border-white/20 bg-black/40'
                  }`}>
                    {isSelected && <span className="material-symbols-outlined text-xs font-bold">check</span>}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="pt-2 border-t border-white/10 flex justify-end shrink-0">
            <button
              onClick={() => onClose()}
              className="px-4 py-2 rounded-xl bg-primary-fixed text-black font-mono-data text-xs font-bold hover:bg-primary-fixed/90 transition-all active:scale-95"
            >
              DONE ({favoriteAppIds.length} SELECTED)
            </button>
          </div>
        </div>
      </div>,
    document.body
  )
}
