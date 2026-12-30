import React, { useState } from 'react'
import { useAppStore } from '../../stores/appStore'
import VaultPinForm from '../../pages/settings/VaultPinForm'

export default function IrisVaultHub({ glassBg, onNavigate, onTriggerChronoLock, onTriggerVault }) {
  const { isVaultUnlocked, lockedApps } = useAppStore()
  const [showPinForm, setShowPinForm] = useState(false)

  const vaultTiles = [
    {
      id: 'iris_vault',
      name: 'IRIS Vault',
      desc: 'Private files, locked apps and failed unlock photos',
      icon: 'inventory_2',
      color: '#eab308',
      badge: 'FILES & APPS',
      locked: true,
      action: () => {
        if (onTriggerVault) onTriggerVault()
      }
    },
    {
      id: 'private_vault',
      name: 'Private Vault',
      desc: 'Private photos, videos and audio recordings',
      icon: 'visibility_off',
      color: '#ef4444',
      badge: 'MEDIA',
      locked: true,
      action: () => {
        if (!isVaultUnlocked) {
          if (onTriggerChronoLock) onTriggerChronoLock('private')
        } else {
          if (onNavigate) onNavigate('private')
        }
      }
    },
    {
      id: 'chrono_key',
      name: 'Vault PIN',
      desc: 'Unlock, then choose a new PIN',
      icon: 'password',
      color: '#a855f7',
      badge: 'PIN / BIOMETRIC',
      locked: false,
      action: () => {
        setShowPinForm(prev => !(prev && isVaultUnlocked))
        if (!isVaultUnlocked && onTriggerChronoLock) onTriggerChronoLock('chrono_key')
      }
    }
  ]

  return (
    <div className="space-y-4 font-mono-data text-xs">
      <div className="p-3 rounded-xl border border-yellow-500/20 flex items-center justify-between" style={{ backgroundColor: glassBg }}>
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-yellow-400 text-lg">admin_panel_settings</span>
          <div>
            <span className="text-[10px] text-yellow-300 font-bold uppercase tracking-wider">IRIS SECURITY REPOSITORY</span>
            <p className="text-[8px] text-white/50">{lockedApps?.length || 0} Apps Isolated • Files and photos encrypted</p>
          </div>
        </div>
        <span className={`text-[8px] font-bold px-2 py-0.5 rounded border ${isVaultUnlocked ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-red-500/20 text-red-300 border-red-500/40'}`}>
          {isVaultUnlocked ? 'AUTHENTICATED' : 'LOCKED'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {vaultTiles.map(tile => (
          <button
            key={tile.id}
            onClick={tile.action}
            style={{ backgroundColor: glassBg }}
            className="p-4 rounded-xl border border-white/10 hover:border-cyan-400/40 transition-all text-left flex items-center justify-between gap-3 group active:scale-98 shadow-lg"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center border group-hover:scale-110 transition-transform flex-shrink-0"
                style={{ backgroundColor: `${tile.color}15`, borderColor: `${tile.color}40` }}
              >
                <span className="material-symbols-outlined text-2xl" style={{ color: tile.color }}>
                  {tile.icon}
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-xs text-white uppercase tracking-wider group-hover:text-cyan-300 transition-colors truncate">
                    {tile.name}
                  </h4>
                  {tile.locked && !isVaultUnlocked && (
                    <span className="material-symbols-outlined text-[11px] text-cyan-400/70">lock</span>
                  )}
                </div>
                <p className="text-[9px] text-white/50 mt-0.5 leading-relaxed truncate">
                  {tile.desc}
                </p>
              </div>
            </div>

            <span
              className="text-[8px] font-bold px-2.5 py-1 rounded border tracking-wider flex-shrink-0"
              style={{ color: tile.color, borderColor: `${tile.color}40`, backgroundColor: `${tile.color}10` }}
            >
              {tile.badge}
            </span>
          </button>
        ))}
      </div>

      {showPinForm && isVaultUnlocked && (
        <div className="px-4 pb-4 pt-1 rounded-xl border border-white/10" style={{ backgroundColor: glassBg }}>
          <VaultPinForm />
        </div>
      )}
    </div>
  )
}
