import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import useIconSrc from '../hooks/useIconSrc'
import useSurfaceMotion from '../hooks/useSurfaceMotion'
import { launchApp } from './LauncherPlugin'
import { useAppStore } from '../stores/appStore'
import { routeAppClick } from '../utils/appClickRouter'
import { registerOpenPicker } from '../utils/openPicker'
import { FOLDER_LIST, FOLDER_SHEET, FolderButton, FolderEmpty, FolderTile, FolderTitle } from './FolderParts'

const FIRST_ICONS = 28

export default function FolderModal({ 
  folder, 
  onClose, 
  onUpdateFolder, 
  onDeleteFolder, 
  installedApps, 
  globalIconTheme,
  setActivePage,
  editing = false
}) {
  const iconSrc = useIconSrc(globalIconTheme)
  const { ref, scrimRef, close: shrink } = useSurfaceMotion(editing)
  const close = () => shrink(onClose)
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => registerOpenPicker(() => closeRef.current()), [])
  const [isEditing, setIsEditing] = useState(editing)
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

  const view = (
    <div 
      data-folder-window
      className="fixed inset-0 z-[100] flex items-center justify-center" 
      onClick={close}
    >
      <div ref={scrimRef} className="absolute inset-0 bg-black/70" />
      <div 
        ref={ref}
        className={FOLDER_SHEET}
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
            <FolderTitle>{folder.name}</FolderTitle>
          )}
          
          <div className="flex gap-2">
            {!folder.isIrisFolder && (
              <FolderButton icon={isEditing ? 'check' : 'edit'} label={isEditing ? 'Save folder' : 'Edit folder'} filled={isEditing} onClick={() => isEditing ? handleSave() : setIsEditing(true)} />
            )}
            <FolderButton icon="close" label="Close folder" onClick={close} />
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
          <div className={FOLDER_LIST}>
            {folderApps.length > 0 ? (showAll ? folderApps : folderApps.slice(0, FIRST_ICONS)).map(app => (
              <FolderTile key={app.packageId} app={app} theme={globalIconTheme} iconSrc={iconSrc} onClick={() => handleAppClick(app)} />
            )) : <FolderEmpty />}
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

  const root = editing && document.querySelector('[data-app-root]')
  return root ? createPortal(view, root) : view
}
