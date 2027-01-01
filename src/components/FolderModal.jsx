import React, { useEffect, useMemo, useRef, useState } from 'react'
import useIconSrc from '../hooks/useIconSrc'
import useSurfaceMotion from '../hooks/useSurfaceMotion'
import { launchApp } from './LauncherPlugin'
import { useAppStore } from '../stores/appStore'
import { routeAppClick } from '../utils/appClickRouter'
import { registerOpenPicker } from '../utils/openPicker'

const FIRST_ICONS = 28

export default function FolderModal({ 
  folder, 
  onClose, 
  onUpdateFolder, 
  onDeleteFolder, 
  installedApps, 
  globalIconTheme,
  setActivePage
}) {
  const iconSrc = useIconSrc(globalIconTheme)
  const { ref, scrimRef, close: shrink } = useSurfaceMotion()
  const close = () => shrink(onClose)
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => registerOpenPicker(() => closeRef.current()), [])
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState(folder.name || '')
  
  // Create a local set of selected apps for editing
  const [selectedApps, setSelectedApps] = useState(() => new Set(folder.apps || []))

  const [showAll, setShowAll] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setShowAll(true), 1000)
    return () => clearTimeout(timer)
  }, [])

  // Find actual app objects for the folder
  const folderApps = useMemo(() => {
    return (folder?.apps || [])
      .map(pkgId => (installedApps || []).find(a => a?.packageId === pkgId))
      .filter(Boolean)
  }, [folder?.apps, installedApps])

  const handleAppClick = (app) => {
    if (isEditing) {
      // Toggle selection
      const newSet = new Set(selectedApps)
      if (newSet.has(app.packageId)) {
        newSet.delete(app.packageId)
      } else {
        newSet.add(app.packageId)
      }
      setSelectedApps(newSet)
    } else {
      const { lockedApps, isVaultUnlocked, setShowChronoLock, setChronoTarget } = useAppStore.getState()
      routeAppClick(app, {
        onNavigate: setActivePage,
        launchApp,
        onTriggerChronoLock: (target) => {
          setChronoTarget(target)
          setShowChronoLock(true)
          onClose()
        },
        lockedApps,
        isVaultUnlocked
      })
      if (!lockedApps?.includes(app.packageId) || isVaultUnlocked) {
        onClose()
      }
    }
  }

  const handleSave = () => {
    onUpdateFolder({
      ...folder,
      name: editName,
      apps: Array.from(selectedApps)
    })
    setIsEditing(false)
  }

  return (
    <div 
      data-folder-window
      className="fixed inset-0 z-[100] flex items-center justify-center" 
      onClick={close}
    >
      <div ref={scrimRef} className="absolute inset-0 bg-black/70" />
      <div 
        ref={ref}
        className="relative folder-sheet folder-flat glass-surface border border-primary-fixed-dim/40 rounded-[1.75rem] w-full max-w-[340px] m-6 p-5 max-h-[70vh] flex flex-col"
        onClick={e => e.stopPropagation()}
        onTouchStart={e => { e.stopPropagation(); setShowAll(true) }}
        onTouchEnd={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          {isEditing ? (
            <input 
              value={editName}
              onChange={e => setEditName(e.target.value)}
              className="bg-black/20 border border-primary-fixed-dim/30 rounded-lg px-3 py-1.5 text-white font-bold outline-none focus:border-primary-fixed-dim w-48"
              placeholder="Folder Name"
            />
          ) : (
            <h2 className="text-xl font-bold text-white tracking-wide">{folder.name}</h2>
          )}
          
          <div className="flex gap-2">
            {!folder.isIrisFolder && (
              <button 
                onClick={() => isEditing ? handleSave() : setIsEditing(true)}
                className={`p-2 rounded-full flex items-center justify-center transition-colors ${
                  isEditing ? 'bg-primary-fixed-dim text-black' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {isEditing ? 'check' : 'edit'}
                </span>
              </button>
            )}
            <button 
              onClick={close}
              className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* Editing Grid (All Apps Checklist) */}
        {isEditing ? (
          <div className="overflow-y-auto pr-2 grid grid-cols-1 gap-2 custom-scrollbar flex-1 max-h-[50vh]">
            {(installedApps || []).map(app => (
              <div 
                key={app.packageId}
                onClick={() => handleAppClick(app)}
                className={`flex items-center justify-between p-3 rounded-xl border transition-colors cursor-pointer ${
                  selectedApps.has(app.packageId) 
                    ? 'border-primary-fixed-dim bg-primary-fixed-dim/10' 
                    : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    selectedApps.has(app.packageId) ? '' : 'grayscale'
                  }`}>
                    {app.icon && (typeof app.icon === 'string') && (app.icon.startsWith('data:') || app.icon.startsWith('http') || app.icon.startsWith('/')) ? (
                      <img src={iconSrc(app.icon)} className="w-6 h-6 object-contain rounded" alt="" />
                    ) : (
                      <span className="material-symbols-outlined text-primary-fixed-dim" style={{ fontSize: '18px' }}>{app.icon || 'rocket_launch'}</span>
                    )}
                  </div>
                  <span className="text-sm font-medium text-white">{app.label}</span>
                </div>
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                  selectedApps.has(app.packageId) ? 'border-primary-fixed-dim bg-primary-fixed-dim' : 'border-white/30'
                }`}>
                  {selectedApps.has(app.packageId) && <span className="material-symbols-outlined text-black text-[14px]">check</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* View Grid (4-column dense grid) */
          <div className="grid grid-cols-4 gap-y-4 gap-x-2 min-h-[8rem] content-start overflow-y-auto scroll-container flex-1 max-h-[50vh] pr-1">
            {folderApps.length > 0 ? (showAll ? folderApps : folderApps.slice(0, FIRST_ICONS)).map(app => (
              <div 
                key={app.packageId}
                onClick={() => handleAppClick(app)}
                className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-90 transition-transform group"
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center bg-white/5 border border-white/10 group-hover:bg-white/10 transition-colors icon-theme-${globalIconTheme.toLowerCase()}`}>
                  {app.icon && (typeof app.icon === 'string') && (app.icon.startsWith('data:') || app.icon.startsWith('http') || app.icon.startsWith('/')) ? (
                    <img src={iconSrc(app.icon)} className="w-8 h-8 object-contain rounded-md" alt="" />
                  ) : (
                    <span className="material-symbols-outlined text-white/80" style={{ fontSize: '24px' }}>{app.icon || 'rocket_launch'}</span>
                  )}
                </div>
                <span className="text-[10.5px] text-white/70 font-medium truncate w-full text-center tracking-wide">{app.label}</span>
              </div>
            )) : (
              <div className="col-span-4 py-12 text-center text-white/40 text-sm font-medium">
                Empty Folder
              </div>
            )}
          </div>
        )}

        {isEditing && !folder.isIrisFolder && (
          <div className="mt-6 pt-4 border-t border-error/20 flex justify-center">
            <button 
              onClick={onDeleteFolder}
              className="text-error font-bold text-sm tracking-wide hover:underline px-4 py-2"
            >
              DELETE FOLDER
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
