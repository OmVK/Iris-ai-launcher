import React, { useState, useEffect } from 'react'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { readThreatPhoto, encryptExistingMedia, THREAT_DIR } from '../utils/vaultMedia'

function threatTimeLabel(name) {
  const [, date, hour, minute, second] = name.match(/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/) || []
  if (!date) return 'Unknown time'
  return new Date(`${date}T${hour}:${minute}:${second}Z`).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

export default function ThreatLogs() {
  const [threats, setThreats] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadedCount, setLoadedCount] = useState(20)
  const [confirmId, setConfirmId] = useState(null)

  useEffect(() => {
    if (!confirmId) return
    const timer = setTimeout(() => setConfirmId(null), 4000)
    return () => clearTimeout(timer)
  }, [confirmId])

  useEffect(() => {
    const fetchThreats = async () => {
      try {
        await encryptExistingMedia()
        const res = await Filesystem.readdir({ path: THREAT_DIR, directory: Directory.Data })
        const files = res.files.filter(f => /^(Private_)?Threat_.*\.(txt|enc)$/.test(f.name))

        const loadedThreats = []
        for (const f of files) {
          const image = await readThreatPhoto(f.name).catch(() => null)
          if (!image) continue

          loadedThreats.push({
            id: f.name,
            time: threatTimeLabel(f.name),
            image
          })
        }
        
        setThreats(loadedThreats.reverse()) // newest first
      } catch(e) {
        // Directory doesn't exist or permission error
      } finally {
        setIsLoading(false)
      }
    }
    fetchThreats()
  }, [])

  const deleteThreat = async (name) => {
    if (confirmId !== name) return setConfirmId(name)
    try {
      await Filesystem.deleteFile({
        path: `Iris_Threats/${name}`,
        directory: Directory.Data
      })
      setThreats(prev => prev.filter(t => t.id !== name))
    } catch(e) {
      console.error(e)
    }
  }

  const purgeAll = async () => {
    if (confirmId !== 'all') return setConfirmId('all')
    setConfirmId(null)
    try {
      for (const t of threats) {
        await Filesystem.deleteFile({
          path: `Iris_Threats/${t.id}`,
          directory: Directory.Data
        })
      }
      setThreats([])
    } catch(e) {
      console.error(e)
    }
  }

  return (
    <div className="flex flex-col h-full bg-error/5 border border-error/20 rounded-lg p-3">
      <div className="flex justify-between items-center mb-3">
        <h2 className="font-label-caps text-[11px] text-error tracking-wider flex items-center gap-1.5 font-bold">
          <span className="material-symbols-outlined text-xs animate-pulse">security_update_warning</span>
          FAILED UNLOCK PHOTOS
        </h2>
        {threats.length > 0 && (
          <button onClick={purgeAll} className="text-error hover:bg-error/20 px-2 py-0.5 rounded font-label-caps text-[10.5px] tracking-wider transition-colors border border-error/40 flex items-center gap-1">
            <span className="material-symbols-outlined text-[10px]">delete_sweep</span>
            {confirmId === 'all' ? 'TAP AGAIN TO DELETE' : 'DELETE ALL'}
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="h-full flex items-center justify-center text-error/50 font-mono-data text-[11px] animate-pulse">
            LOADING...
          </div>
        ) : threats.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-error/40 italic">
            <span className="material-symbols-outlined text-xl mb-1 opacity-50">verified_user</span>
            NO FAILED ATTEMPTS.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pb-4">
            {threats.slice(0, loadedCount).map(threat => (
              <div key={threat.id} className="relative rounded overflow-hidden border border-error/50 bg-black/80 shadow-[0_0_15px_rgba(255,23,68,0.2)] flex flex-col group">
                <div className="aspect-[3/4] w-full bg-black relative">
                  <img src={threat.image} alt="Failed unlock photo" className="w-full h-full object-cover opacity-90 grayscale-[20%] sepia-[20%] hue-rotate-[-50deg] contrast-125" />
                  <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,rgba(0,0,0,0.1)_2px,rgba(0,0,0,0.1)_4px)] pointer-events-none mix-blend-overlay"></div>
                </div>

                <div className="bg-error/20 text-white text-[10px] border-t border-error/50 flex justify-between items-center gap-1 pl-2">
                  <span className="min-w-0 break-words py-1">{threat.time}</span>
                  <button onClick={() => deleteThreat(threat.id)} aria-label="Delete photo" className="shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center text-error active:scale-90 transition-transform">
                    {confirmId === threat.id ? <span className="font-bold px-1">DELETE?</span> : <span className="material-symbols-outlined text-lg">delete</span>}
                  </button>
                </div>
              </div>
            ))}
            {loadedCount < threats.length && (
              <button
                onClick={() => setLoadedCount(prev => Math.min(prev + 20, threats.length))}
                className="col-span-2 py-2 text-[11px] font-label-caps tracking-widest text-error/70 border border-error/30 rounded hover:bg-error/10 transition-colors"
              >
                LOAD MORE ({threats.length - loadedCount})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
