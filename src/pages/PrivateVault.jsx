import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Filesystem, Directory } from '@capacitor/filesystem'
import useRubberBandOverscroll from '../hooks/useRubberBandOverscroll'
import { pickAndHideVaultMedia, restoreVaultFileToGallery, revokeVaultSession, isNative } from '../components/LauncherPlugin'
import { useAppStore } from '../stores/appStore'
import { VAULT_FOLDERS, isVaultMediaFile, classifyVaultMediaType, buildVaultFileName, originalVaultName } from '../utils/privateVaultUtils'
import { readVaultPhoto, openVaultPlayback, closeVaultPlayback, encryptExistingMedia } from '../utils/vaultMedia'

export default function PrivateVault({ onNavigate }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [hiding, setHiding] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [selectedItem, setSelectedItem] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [playback, setPlayback] = useState(null)
  const [loadedCount, setLoadedCount] = useState(24)
  const scrollRef = useRef(null)
  const fileInputRef = useRef(null)
  const pickingExternalRef = useRef(false)
  useRubberBandOverscroll(scrollRef, true)

  const resolveBatch = useCallback(async (batch) => {
    const resolvedMap = new Map()
    await Promise.all(batch.map(async (item) => {
      try {
        resolvedMap.set(item.id, { data: await readVaultPhoto(item.folder, item.name), loaded: true })
      } catch {}
    }))
    if (resolvedMap.size > 0) {
      setItems(prev => prev.map(i => resolvedMap.has(i.id) ? { ...i, ...resolvedMap.get(i.id) } : i))
    }
  }, [])

  const loadMedia = useCallback(async () => {
    try {
      setLoading(true)
      await encryptExistingMedia()
      const collected = []
      for (const folder of VAULT_FOLDERS) {
        const res = await Filesystem.readdir({ path: folder, directory: Directory.Data }).catch(() => ({ files: [] }))
        for (const file of (res.files || [])) {
          const fileName = typeof file === 'string' ? file : file.name
          if (!isVaultMediaFile(fileName)) continue
          const kind = classifyVaultMediaType(fileName)
          collected.push({
            id: `${folder}/${fileName}`,
            folder,
            name: fileName,
            isVideo: kind === 'video',
            isAudio: kind === 'audio',
            isPhoto: kind === 'photo',
            data: null,
            loaded: kind !== 'photo'
          })
        }
      }
      collected.sort((a, b) => b.name.localeCompare(a.name))
      setItems(collected)
      await resolveBatch(collected.slice(0, 24).filter(i => i.isPhoto))
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [resolveBatch])

  useEffect(() => {
    loadMedia()
    return () => {
      if (!pickingExternalRef.current) {
        useAppStore.getState().setIsVaultUnlocked(false)
        revokeVaultSession().catch(() => {})
      }
    }
  }, [loadMedia])

  const selectedId = selectedItem?.id
  useEffect(() => { setConfirmDelete(false) }, [selectedId])

  const mediaItem = selectedItem && !selectedItem.isPhoto ? selectedItem : null
  const mediaFolder = mediaItem?.folder
  const mediaName = mediaItem?.name

  useEffect(() => {
    if (!mediaName) return
    let closed = false
    let opened = null
    openVaultPlayback(mediaFolder, mediaName).then(result => {
      if (closed) return closeVaultPlayback(result)
      opened = result
      setPlayback(result)
    }).catch(e => {
      console.warn('Vault media could not be opened:', e)
      if (!closed) setPlayback({ error: true })
    })
    return () => {
      closed = true
      setPlayback(null)
      closeVaultPlayback(opened).catch(() => {})
    }
  }, [mediaFolder, mediaName])

  const handleExitVault = useCallback(() => {
    useAppStore.getState().setIsVaultUnlocked(false)
    revokeVaultSession().catch(() => {})
    if (onNavigate) onNavigate('iris_tools')
  }, [onNavigate])

  const handleHideFromPhone = async () => {
    if (hiding) return
    if (!isNative) {
      fileInputRef.current?.click()
      return
    }
    setHiding(true)
    pickingExternalRef.current = true
    setStatusMsg('')
    try {
      const res = await pickAndHideVaultMedia()
      if (res?.cancelled) {
        setStatusMsg('')
      } else if (res?.error) {
        setStatusMsg(res.error)
      } else if (res?.hiddenCount > 0) {
        const msg = res.deletePromptShown
          ? `Hidden ${res.hiddenCount} file(s) in Private Vault. Confirm Gallery removal if prompted.`
          : res.removedCount > 0
            ? `Moved ${res.hiddenCount} file(s) from Gallery into Private Vault.`
            : `Copied ${res.hiddenCount} file(s) into Private Vault.`
        setStatusMsg(res.failedCount > 0 ? `${msg} ${res.failedCount} file(s) could not be added and were left in the Gallery.` : msg)
        await loadMedia()
      } else if (res?.failedCount > 0) {
        setStatusMsg('Those files could not be added. They are still in your Gallery.')
      }
    } finally {
      pickingExternalRef.current = false
      setHiding(false)
    }
  }

  const handleWebFileImport = async (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    await Filesystem.mkdir({ path: 'private_vault', directory: Directory.Data }).catch(() => {})
    const now = Date.now()
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const buf = await file.arrayBuffer()
      let bin = ''
      const bytes = new Uint8Array(buf)
      for (let j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j])
      await Filesystem.writeFile({
        path: `private_vault/${buildVaultFileName(file.name, now, i)}`,
        data: btoa(bin),
        directory: Directory.Data
      }).catch(() => {})
    }
    e.target.value = ''
    setStatusMsg(`Added ${files.length} file(s) to Private Vault.`)
    await loadMedia()
  }

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
      const next = items.filter(i => !i.loaded).slice(0, 20)
      if (next.length > 0) resolveBatch(next)
    }
  }, [items, resolveBatch])

  const deleteItem = async (item) => {
    try {
      await Filesystem.deleteFile({ path: `${item.folder}/${item.name}`, directory: Directory.Data })
      setItems(prev => prev.filter(i => i.id !== item.id))
      if (selectedItem?.id === item.id) setSelectedItem(null)
    } catch (e) {
      setStatusMsg(`Delete failed: ${e.message}`)
    }
  }

  const exportItemToPhone = async (item) => {
    setStatusMsg('Moving back to phone Gallery...')
    let movedOk = false
    if (isNative) {
      const res = await restoreVaultFileToGallery(item.folder, item.name)
      if (res?.restored) {
        movedOk = true
      } else {
        setStatusMsg(`Restore error: ${res?.error || 'Unknown error'}`)
        return
      }
    }
    if (!movedOk) {
      try {
        const fileData = await Filesystem.readFile({ path: `${item.folder}/${item.name}`, directory: Directory.Data })
        await Filesystem.writeFile({ path: `Iris_${item.name}`, data: fileData.data, directory: Directory.Documents })
        movedOk = true
      } catch (e) {
        setStatusMsg(`Restore failed: ${e.message}`)
        return
      }
    }
    if (movedOk) {
      await Filesystem.deleteFile({ path: `${item.folder}/${item.name}`, directory: Directory.Data }).catch(() => {})
      setItems(prev => prev.filter(i => i.id !== item.id))
      setSelectedItem(null)
      setStatusMsg(`Restored ${originalVaultName(item.name)} back to Gallery and removed from Vault.`)
    }
  }

  return (
    <div ref={scrollRef} onScroll={handleScroll} className="flex-1 flex flex-col h-full bg-[#020617] text-white p-4 pt-16 overflow-y-auto">
      <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" className="hidden" onChange={handleWebFileImport} />

      {onNavigate && (
        <button onClick={handleExitVault} className="flex items-center gap-1 text-on-surface-variant/50 hover:text-cyan-400 text-xs font-mono-data mb-3 transition-colors select-none">
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          IRIS TOOLS
        </button>
      )}

      <div className="flex flex-wrap justify-between items-center gap-3 mb-4 border-b border-primary-fixed-dim/20 pb-4">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-primary-fixed-dim text-3xl">visibility_off</span>
          <div>
            <h1 className="text-xl font-bold tracking-widest text-primary-fixed-dim uppercase">Private Vault</h1>
            <p className="text-[11px] text-on-surface-variant/60 font-mono-data uppercase">Hidden Photos & Videos · Invisible to Gallery</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleHideFromPhone}
          disabled={hiding}
          className="px-3.5 py-2 bg-primary-fixed text-black rounded-xl font-label-caps text-[11px] font-bold tracking-wider hover:bg-primary-fixed/90 transition-all flex items-center gap-1.5 disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-sm">add_photo_alternate</span>
          <span>{hiding ? 'HIDING...' : 'HIDE PHOTOS / VIDEOS'}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-primary-fixed/10 border border-primary-fixed/30 text-[11px] font-mono-data text-primary-fixed">
          {statusMsg}
        </div>
      )}

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-primary-fixed-dim animate-pulse">
          <span className="material-symbols-outlined text-4xl animate-spin">refresh</span>
          <p className="font-mono-data text-[11px] uppercase">Opening encrypted vault...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-on-surface-variant/40 py-12 text-center">
          <span className="material-symbols-outlined text-6xl mb-4 text-cyan-400/40">enhanced_encryption</span>
          <p className="font-mono-data text-xs uppercase max-w-sm leading-relaxed text-slate-300">
            No hidden media in Private Vault yet.
          </p>
          <p className="font-mono-data text-[11px] text-slate-400 max-w-sm mt-2">
            Tap &quot;HIDE PHOTOS / VIDEOS&quot; above to lock photos and videos inside IRIS Vault and remove them from your phone&apos;s public Gallery.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {items.slice(0, loadedCount).map(item => (
            <div
              key={item.id}
              onClick={() => setSelectedItem(item)}
              className="relative group rounded-xl overflow-hidden border border-cyan-500/20 hover:border-cyan-400/60 bg-black/60 aspect-square flex items-center justify-center cursor-pointer shadow-lg transition-all"
            >
              {item.isAudio ? (
                <span className="material-symbols-outlined text-emerald-400 text-4xl">mic</span>
              ) : item.isVideo ? (
                <span className="material-symbols-outlined text-purple-400 text-4xl">videocam</span>
              ) : item.data ? (
                <img src={item.data} alt={item.name} className="object-cover w-full h-full pointer-events-none" />
              ) : (
                <span className="material-symbols-outlined text-primary-fixed-dim animate-pulse text-2xl">image</span>
              )}
              <div className="absolute bottom-0 left-0 right-0 bg-black/85 px-2 py-1 pointer-events-none">
                <p className="text-[10px] font-mono text-white/70 truncate">{originalVaultName(item.name)}</p>
              </div>
            </div>
          ))}
          {loadedCount < items.length && (
            <button
              onClick={() => {
                setLoadedCount(prev => Math.min(prev + 20, items.length))
                const next = items.filter(i => !i.loaded).slice(0, 20)
                if (next.length > 0) resolveBatch(next)
              }}
              className="col-span-2 sm:col-span-3 md:col-span-4 py-2.5 text-[11px] font-label-caps tracking-widest text-primary-fixed-dim border border-primary-fixed-dim/30 rounded-xl hover:bg-primary-fixed-dim/10 transition-colors mt-2"
            >
              LOAD MORE ({items.length - loadedCount})
            </button>
          )}
        </div>
      )}

      {selectedItem && (
        <div className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4">
          <div className="absolute top-6 right-6 flex gap-3 z-50">
            <button onClick={() => exportItemToPhone(selectedItem)} title="Restore to Phone Gallery" className="w-11 h-11 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 flex items-center justify-center hover:bg-cyan-500 hover:text-black transition-all">
              <span className="material-symbols-outlined text-xl">download</span>
            </button>
            <button onClick={() => setConfirmDelete(true)} title="Delete Permanently" aria-label="Delete permanently" className="w-11 h-11 rounded-full bg-red-500/20 text-red-300 border border-red-400/40 flex items-center justify-center hover:bg-red-500 hover:text-white transition-all">
              <span className="material-symbols-outlined text-xl">delete</span>
            </button>
            <button onClick={() => setSelectedItem(null)} title="Close" className="w-11 h-11 rounded-full bg-white/10 text-white border border-white/20 flex items-center justify-center hover:bg-white/30 transition-all">
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          </div>

          {!selectedItem.isPhoto && !playback?.src ? (
            <p className="font-mono-data text-xs text-white/70 uppercase">
              {playback?.error ? 'This file could not be opened' : 'Decrypting...'}
            </p>
          ) : selectedItem.isAudio ? (
            <audio src={playback.src} controls autoPlay className="w-full max-w-md" />
          ) : selectedItem.isVideo ? (
            <video src={playback.src} controls autoPlay playsInline className="max-w-full max-h-[80vh] rounded-xl border border-purple-500/30 shadow-2xl" />
          ) : (
            <img src={selectedItem.data} alt={selectedItem.name} className="max-w-full max-h-[80vh] object-contain rounded-xl border border-cyan-500/30 shadow-2xl" />
          )}
          <p className="mt-4 font-mono text-xs text-white/60 tracking-wider">{originalVaultName(selectedItem.name)}</p>
          {statusMsg && (
            <div className="mt-3 px-3.5 py-2 rounded-xl bg-primary-fixed/15 border border-primary-fixed/40 text-xs font-mono-data text-primary-fixed text-center max-w-md">
              {statusMsg}
            </div>
          )}
          {confirmDelete && (
            <div className="absolute inset-x-4 bottom-10 z-50 mx-auto max-w-md p-4 rounded-xl border border-red-400/40 bg-[#0f131c] text-center font-mono-data">
              <p className="text-xs text-white">Delete this file forever? It is not in your Gallery and cannot be restored.</p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button onClick={() => setConfirmDelete(false)} className="py-2.5 rounded-lg border border-white/20 bg-white/5 text-[11px] font-bold text-white/80 active:scale-95 transition-transform">KEEP</button>
                <button onClick={() => deleteItem(selectedItem)} className="py-2.5 rounded-lg border border-red-400/40 bg-red-500/20 text-[11px] font-bold text-red-300 active:scale-95 transition-transform">DELETE</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
