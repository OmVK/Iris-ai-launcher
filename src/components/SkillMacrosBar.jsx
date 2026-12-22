import React, { useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import {
  loadSkillMacros,
  upsertSkillMacro,
  deleteSkillMacro,
  executeSkillMacro
} from '../utils/skillMacros'
import {
  setDoNotDisturb,
  setVolumeLevel,
  setBrightness,
  setFlashlight,
  revokeVaultSession,
  launchApp as nativeLaunchApp
} from './LauncherPlugin'
import { useAppStore } from '../stores/appStore'
import HapticFeedback from '../utils/HapticFeedback'

const ICON_OPTIONS = ['bolt', 'self_improvement', 'directions_car', 'theaters', 'bedtime', 'work', 'fitness_center', 'shield_lock']

export default function SkillMacrosBar({ installedApps = [], onLaunchApp, onClose }) {
  const [macros, setMacros] = useState(() => loadSkillMacros())
  const [activeId, setActiveId] = useState(null)
  const [statusLabel, setStatusLabel] = useState('')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftIcon, setDraftIcon] = useState('bolt')
  const [useDnd, setUseDnd] = useState(false)
  const [dndVal, setDndVal] = useState(true)
  const [useVol, setUseVol] = useState(true)
  const [volVal, setVolVal] = useState(30)
  const [useBri, setUseBri] = useState(false)
  const [briVal, setBriVal] = useState(70)
  const [lockVault, setLockVault] = useState(false)
  const [targetPkg, setTargetPkg] = useState('')

  const handleRunMacro = useCallback(async (macro) => {
    HapticFeedback.light()
    setActiveId(macro.id)
    setStatusLabel(`Running ${macro.name}...`)
    const res = await executeSkillMacro(macro, {
      setDoNotDisturb,
      setVolumeLevel,
      setBrightness,
      setFlashlight,
      installedApps,
      lockVault: async () => {
        await revokeVaultSession()
        useAppStore.getState().setIsVaultUnlocked(false)
        useAppStore.getState().setShowVaultExplorer(false)
      },
      launchApp: async (pkgId, label) => {
        const matched = installedApps.find(a => a.packageId === pkgId)
        if (matched && onLaunchApp) {
          onLaunchApp(matched)
          if (onClose) onClose()
        } else {
          await nativeLaunchApp(pkgId, label)
          if (onClose) onClose()
        }
      }
    })
    setActiveId(null)
    setStatusLabel(`${res.macroName} (${res.executedSteps} steps)`)
    setTimeout(() => setStatusLabel(''), 2400)
  }, [installedApps, onLaunchApp, onClose])

  const openNewEditor = () => {
    setDraftName('')
    setDraftIcon('bolt')
    setUseDnd(false)
    setDndVal(true)
    setUseVol(true)
    setVolVal(30)
    setUseBri(false)
    setBriVal(70)
    setLockVault(false)
    setTargetPkg('')
    setIsEditorOpen(true)
  }

  const handleSaveMacro = () => {
    if (!draftName.trim()) return
    const steps = {}
    if (useDnd) steps.dnd = dndVal
    if (useVol) steps.volume = volVal
    if (useBri) steps.brightness = briVal
    if (lockVault) steps.lockVault = true
    if (targetPkg) {
      const app = installedApps.find(a => a.packageId === targetPkg)
      steps.launchPackageId = targetPkg
      steps.launchAppLabel = app?.label || targetPkg
    }
    const updated = upsertSkillMacro({
      id: `custom_${Date.now()}`,
      name: draftName.trim(),
      icon: draftIcon,
      steps
    })
    setMacros(updated)
    setIsEditorOpen(false)
  }

  const handleDelete = (e, id) => {
    e.stopPropagation()
    setMacros(deleteSkillMacro(id))
  }

  return (
    <div className="rounded-2xl border border-primary-fixed/25 bg-[#0a0e1a]/95 px-3.5 py-2.5 shadow-lg">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-primary-fixed text-sm">bolt</span>
          <span className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-white/90">
            SKILL MACROS
          </span>
          {statusLabel && (
            <span className="text-[9px] font-mono-data text-primary-fixed pl-1 truncate">
              {statusLabel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={openNewEditor}
          className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[9px] font-mono-data text-primary-fixed bg-primary-fixed/10 hover:bg-primary-fixed/20 border border-primary-fixed/30 transition-all active:scale-95"
        >
          <span className="material-symbols-outlined text-xs">add</span>
          <span>MACRO</span>
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {macros.map(macro => {
          const running = activeId === macro.id
          const isCustom = String(macro.id).startsWith('custom_')
          return (
            <div
              key={macro.id}
              onClick={() => handleRunMacro(macro)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono-data shrink-0 cursor-pointer transition-all active:scale-95 ${
                running
                  ? 'bg-primary-fixed/25 border-primary-fixed text-primary-fixed'
                  : 'bg-white/[0.03] border-white/10 text-white/85 hover:border-primary-fixed/40 hover:text-primary-fixed'
              }`}
            >
              <span className="material-symbols-outlined text-sm text-primary-fixed">{macro.icon || 'bolt'}</span>
              <span>{macro.name}</span>
              {isCustom && (
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, macro.id)}
                  className="text-white/35 hover:text-red-400 ml-0.5 flex items-center"
                  title="Delete macro"
                >
                  <span className="material-symbols-outlined text-xs">close</span>
                </button>
              )}
            </div>
          )
        })}
      </div>

      {isEditorOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-arc-modal="true"
          onTouchStart={e => e.stopPropagation()}
          onTouchMove={e => e.stopPropagation()}
          onTouchEnd={e => e.stopPropagation()}
          className="fixed inset-0 z-[10060] flex items-center justify-center px-4 py-10"
        >
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setIsEditorOpen(false)} />
          <div className="relative z-10 w-full max-w-md max-h-[82dvh] flex flex-col gap-3 rounded-2xl border border-primary-fixed/40 bg-[#070b14]/95 p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 shrink-0">
              <span className="text-xs font-mono-data font-bold text-white uppercase tracking-wider">NEW SKILL MACRO</span>
              <button type="button" onClick={() => setIsEditorOpen(false)} className="text-white/40 hover:text-white p-1">
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
              <input
                type="text"
                value={draftName}
                onChange={e => setDraftName(e.target.value)}
                placeholder="Routine name (e.g. Gym, Study, Work)"
                className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-mono-data focus:border-primary-fixed/50 focus:outline-none"
              />

              <div className="flex items-center gap-1.5 flex-wrap">
                {ICON_OPTIONS.map(ic => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setDraftIcon(ic)}
                    className={`p-2 rounded-xl border ${draftIcon === ic ? 'bg-primary-fixed/20 border-primary-fixed text-primary-fixed' : 'bg-white/5 border-white/10 text-white/50'}`}
                  >
                    <span className="material-symbols-outlined text-sm">{ic}</span>
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs font-mono-data text-white/85">
                <span>Set Do Not Disturb</span>
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={useDnd} onChange={e => setUseDnd(e.target.checked)} />
                  {useDnd && (
                    <button type="button" onClick={() => setDndVal(!dndVal)} className="px-2 py-0.5 rounded bg-primary-fixed/20 text-primary-fixed text-[10px]">
                      {dndVal ? 'ON' : 'OFF'}
                    </button>
                  )}
                </div>
              </label>

              <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <label className="flex items-center justify-between text-xs font-mono-data text-white/85">
                  <span>Media Volume ({volVal}%)</span>
                  <input type="checkbox" checked={useVol} onChange={e => setUseVol(e.target.checked)} />
                </label>
                {useVol && (
                  <input type="range" min="0" max="100" value={volVal} onChange={e => setVolVal(Number(e.target.value))} className="w-full" />
                )}
              </div>

              <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <label className="flex items-center justify-between text-xs font-mono-data text-white/85">
                  <span>Screen Brightness ({briVal}%)</span>
                  <input type="checkbox" checked={useBri} onChange={e => setUseBri(e.target.checked)} />
                </label>
                {useBri && (
                  <input type="range" min="5" max="100" value={briVal} onChange={e => setBriVal(Number(e.target.value))} className="w-full" />
                )}
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs font-mono-data text-white/85">
                <span>Lock Private Vault</span>
                <input type="checkbox" checked={lockVault} onChange={e => setLockVault(e.target.checked)} />
              </label>

              <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                <span className="text-[10px] font-mono-data text-white/60 block">OPTIONAL APP OR CLONE TO LAUNCH</span>
                <select
                  value={targetPkg}
                  onChange={e => setTargetPkg(e.target.value)}
                  className="w-full bg-[#0a0e17] border border-white/15 rounded-lg p-2 text-xs text-white font-mono-data focus:outline-none"
                >
                  <option value="">None</option>
                  {installedApps.map(app => (
                    <option key={app.packageId} value={app.packageId}>
                      {app.label} ({app.packageId})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-white/5 text-white/70 font-mono-data text-xs"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleSaveMacro}
                disabled={!draftName.trim()}
                className="px-4 py-1.5 rounded-xl bg-primary-fixed text-black font-mono-data text-xs font-bold disabled:opacity-40"
              >
                SAVE MACRO
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
