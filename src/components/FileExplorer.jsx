import React, { useState, useEffect, useRef } from 'react'
import FileCreator from './FileCreator'
import { secureDataReady, SecureStorage, VAULT_FILES_KEY } from '../utils/secureStorage'

const INITIAL_FS = {
  "/": { type: 'dir', children: ['documents', 'downloads', 'vault_private'] },
  "/documents": { type: 'dir', children: ['welcome.md'] },
  "/documents/welcome.md": {
    type: 'file',
    content: "# Welcome to IRIS\nKeep short notes and text files here. Tap the add button to create one."
  },
  "/downloads": { type: 'dir', children: [] },
  "/vault_private": { type: 'dir', children: [], locked: true }
}

export default function FileExplorer({ isVaultUnlocked = false, onTriggerUnlock }) {
  const [fs, setFs] = useState(INITIAL_FS)
  const [ready, setReady] = useState(false)
  const savedJsonRef = useRef(null)
  const [currentPath, setCurrentPath] = useState('/documents')
  const [selectedFile, setSelectedFile] = useState(null)
  const [confirmPath, setConfirmPath] = useState(null)
  useEffect(() => { setConfirmPath(null) }, [selectedFile])
  const [showCreator, setShowCreator] = useState(false)
  const [alertMsg, setAlertMsg] = useState('')
  const [isDragOver, setIsDragOver] = useState(false)

  useEffect(() => {
    let cancelled = false
    secureDataReady.then(() => {
      if (cancelled) return
      try {
        const saved = localStorage.getItem(VAULT_FILES_KEY)
        if (!saved && SecureStorage.hasStored(VAULT_FILES_KEY)) throw new Error('Secure Files could not be decrypted')
        const loaded = saved ? JSON.parse(saved) : INITIAL_FS
        savedJsonRef.current = JSON.stringify(loaded)
        setFs(loaded)
        setReady(true)
      } catch (e) {
        console.warn('Secure Files could not be opened:', e)
        setAlertMsg('Your files could not be unlocked. Restart IRIS and try again.')
      }
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!ready) return
    const json = JSON.stringify(fs)
    if (json === savedJsonRef.current) return
    savedJsonRef.current = json
    localStorage.setItem(VAULT_FILES_KEY, json)
    SecureStorage.whenSaved(VAULT_FILES_KEY).then((saved) => {
      if (saved === false) setAlertMsg('This change could not be saved. Free some storage and try again.')
    })
  }, [fs, ready])

  const getDirectoryContents = (path) => {
    const dir = fs[path]
    if (!dir || dir.type !== 'dir') return []
    return dir.children.map(name => {
      const fullPath = path === '/' ? `/${name}` : `${path}/${name}`
      return {
        name,
        fullPath,
        ...fs[fullPath]
      }
    })
  }

  const navigateTo = (path) => {
    const target = fs[path]
    if (target && target.locked && !isVaultUnlocked) {
      setAlertMsg("Unlock the vault with your PIN to open this folder.")
      if (onTriggerUnlock) onTriggerUnlock()
      return
    }
    setCurrentPath(path)
    setSelectedFile(null)
    setShowCreator(false)
    setAlertMsg('')
  }

  const goUp = () => {
    if (currentPath === '/') return
    const segments = currentPath.split('/')
    segments.pop()
    const parent = segments.join('/') || '/'
    navigateTo(parent)
  }

  const handleDelete = (name, fullPath) => {
    const updatedChildren = fs[currentPath].children.filter(c => c !== name)
    const newFs = { ...fs }
    delete newFs[fullPath]
    
    // Recursively clean directories if it was a directory
    if (fs[fullPath].type === 'dir') {
      Object.keys(newFs).forEach(key => {
        if (key.startsWith(fullPath)) delete newFs[key]
      })
    }

    newFs[currentPath] = {
      ...newFs[currentPath],
      children: updatedChildren
    }

    setFs(newFs)
    setSelectedFile(null)
    setAlertMsg(`Deleted ${name}`)
  }

  // Drag and Drop implementation
  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDragOver(true)
  }

  const handleDragLeave = () => {
    setIsDragOver(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragOver(false)
    if (!ready) return
    const files = e.dataTransfer.files
    if (files.length === 0) return

    const file = files[0]
    const reader = new FileReader()

    reader.onload = (event) => {
      const content = event.target.result
      const sanitizedName = file.name.replace(/[/\s]/g, '_')
      const fullPath = currentPath === '/' ? `/${sanitizedName}` : `${currentPath}/${sanitizedName}`

      if (fs[fullPath]) {
        setAlertMsg(`Error: File ${sanitizedName} already exists.`)
        return
      }

      setFs(prev => ({
        ...prev,
        [currentPath]: {
          ...prev[currentPath],
          children: [...prev[currentPath].children, sanitizedName]
        },
        [fullPath]: {
          type: 'file',
          content: typeof content === 'string' ? content : "[Binary content parsed successfully]"
        }
      }))
      setAlertMsg(`Added ${sanitizedName}`)
    }

    reader.readAsText(file)
  }

  const contents = getDirectoryContents(currentPath)

  return (
    <div className="flex flex-col h-full bg-black/40 rounded-xl border border-outline-variant/30 overflow-hidden font-mono-data text-xs text-[#dfe2ef]">
      {/* Explorer Header */}
      <div className="bg-surface-container/60 px-4 py-2 border-b border-outline-variant/30 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary-fixed-dim text-sm">folder_open</span>
          <span className="text-[11px] text-primary-fixed-dim tracking-wider">WORKSPACE: {currentPath}</span>
        </div>
        <div className="flex gap-2">
          <button 
            disabled={currentPath === '/'}
            onClick={goUp} 
            className="p-1 rounded hover:bg-white/10 text-on-surface-variant disabled:opacity-30"
          >
            <span className="material-symbols-outlined text-sm">arrow_upward</span>
          </button>
          <button 
            onClick={() => setShowCreator(prev => !prev)}
            disabled={!ready}
            className="px-2 py-0.5 rounded bg-primary-fixed-dim/20 text-primary-fixed-dim border border-primary-fixed-dim/30 hover:bg-primary-fixed-dim/30"
          >
            + NEW FILE
          </button>
        </div>
      </div>

      {/* Main Panel */}
      <div className="flex-1 flex overflow-hidden min-h-0 relative">
        {/* Dynamic drop zone overlay */}
        <div 
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex-1 overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 relative transition-all duration-300 ${
            isDragOver ? 'bg-primary-fixed-dim/10 border-2 border-dashed border-primary-fixed-dim m-2 rounded-lg' : ''
          }`}
        >
          {isDragOver && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-primary-fixed-dim">
              <span className="material-symbols-outlined text-4xl animate-bounce">download</span>
              <span className="font-label-caps text-xs tracking-widest mt-2">ADD A FILE</span>
            </div>
          )}

          {ready && !isDragOver && contents.map((item) => {
            const isDir = item.type === 'dir'
            const isLocked = item.locked && !isVaultUnlocked

            return (
              <div 
                key={item.fullPath}
                onClick={() => isDir ? navigateTo(item.fullPath) : setSelectedFile(item)}
                className={`p-3 rounded-lg border flex flex-col items-center text-center cursor-pointer transition-all active:scale-95 ${
                  isLocked 
                    ? 'border-error/30 bg-error-container/5 hover:border-error/60'
                    : 'border-primary-fixed-dim/10 bg-surface-container/20 hover:border-primary-fixed-dim/30 hover:shadow-[0_0_8px_rgba(var(--primary-rgb),0.15)]'
                }`}
              >
                <span className={`material-symbols-outlined text-3xl mb-1 ${
                  isLocked ? 'text-error' : isDir ? 'text-secondary-fixed-dim' : 'text-primary-fixed-dim'
                }`}>
                  {isLocked ? 'lock' : isDir ? 'folder' : 'description'}
                </span>
                <span className="w-full truncate text-[11px] uppercase tracking-wide">
                  {item.name}
                </span>
              </div>
            )
          })}
        </div>

        {/* File Content Preview Side Drawer */}
        {selectedFile && (
          <div className="w-64 bg-surface-container border-l border-outline-variant/40 p-4 flex flex-col min-h-0">
            <div className="flex justify-between items-center pb-2 border-b border-white/10 mb-2">
              <h3 className="font-bold text-[11px] text-primary-fixed-dim uppercase truncate w-40">{selectedFile.name}</h3>
              <button onClick={() => setSelectedFile(null)} className="text-on-surface-variant hover:text-white">
                <span className="material-symbols-outlined text-xs">close</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto bg-black/40 p-2 rounded text-[10.5px] whitespace-pre-wrap font-mono-data leading-relaxed mb-3 border border-white/5">
              {selectedFile.content}
            </div>
            <button 
              onClick={() => confirmPath === selectedFile.fullPath ? handleDelete(selectedFile.name, selectedFile.fullPath) : setConfirmPath(selectedFile.fullPath)}
              className="py-1.5 rounded bg-error-container/20 border border-error/30 text-error hover:bg-error-container/40 text-[11px] font-bold"
            >
              {confirmPath === selectedFile.fullPath ? 'TAP AGAIN TO DELETE' : 'DELETE FILE'}
            </button>
          </div>
        )}

        {/* New File creator panel */}
        {showCreator && (
          <FileCreator
            onCreated={(name, content) => {
              const sanitizedName = name.replace(/[/\s]/g, '_')
              const fullPath = currentPath === '/' ? `/${sanitizedName}` : `${currentPath}/${sanitizedName}`
              if (fs[fullPath]) { setAlertMsg("A file with this name already exists."); return }
              const updatedFs = {
                ...fs,
                [currentPath]: { ...fs[currentPath], children: [...fs[currentPath].children, sanitizedName] },
                [fullPath]: { type: 'file', content }
              }
              setFs(updatedFs); setShowCreator(false)
              setAlertMsg(`Created ${sanitizedName}`)
            }}
            onCancel={() => setShowCreator(false)}
          />
        )}
      </div>

      {/* Explorer Alerts Footer */}
      {alertMsg && (
        <div className="bg-surface-container-high px-4 py-1.5 border-t border-outline-variant/30 text-[10.5px] text-primary-fixed-dim flex items-center justify-between animate-pulse">
          <span>{alertMsg}</span>
          <button onClick={() => setAlertMsg('')}>
            <span className="material-symbols-outlined text-xs">close</span>
          </button>
        </div>
      )}
    </div>
  )
}
