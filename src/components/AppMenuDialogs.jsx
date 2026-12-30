import { useState } from 'react'
import { useAppsStore } from '../stores/appsStore'
import { useThemeStore } from '../stores/themeStore'
import { withCustomLabel } from '../utils/appNames'
import { placeInFolder, placeInNewFolder } from '../utils/homePlacement'
import Overlay from './Overlay'

const INPUT = 'w-full bg-black/40 border border-primary-fixed-dim/30 rounded-lg px-3 py-2 text-white text-sm outline-none focus:border-primary-fixed-dim'
const PRIMARY = 'px-3 py-2 rounded-lg bg-primary-fixed-dim/20 border border-primary-fixed-dim/40 text-primary-fixed-dim font-bold text-[11px] uppercase active:scale-95 transition-transform disabled:opacity-40'
const SECONDARY = 'px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-on-surface-variant font-bold text-[11px] uppercase active:scale-95 transition-transform'

function Dialog({ title, onClose, children }) {
  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-label={title} className="absolute left-1/2 top-[14vh] -translate-x-1/2 w-[calc(100%-48px)] max-w-sm bg-[#020617]/95 border border-primary-fixed-dim/40 rounded-2xl p-4 space-y-3 font-mono-data shadow-[0_0_25px_rgba(var(--primary-rgb),0.35)]">
        <p className="text-xs font-bold uppercase text-primary-fixed-dim tracking-wider truncate">{title}</p>
        {children}
      </div>
    </Overlay>
  )
}

function RenameDialog({ app, onClose, onDone }) {
  const originalName = app.baseLabel || app.label
  const [name, setName] = useState(app.label)

  const save = (value) => {
    useAppsStore.getState().setInstalledApps(apps => apps.map(a => a.packageId === app.packageId ? withCustomLabel(a, value) : a))
    onDone(value.trim() ? 'NAME SAVED' : 'ORIGINAL NAME RESTORED')
  }

  return (
    <Dialog title={`Rename ${originalName}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(name) }}>
        <input autoFocus aria-label="App name" value={name} maxLength={40} onFocus={e => e.target.select()} onChange={e => setName(e.target.value)} className={INPUT} />
        <div className="flex justify-end gap-2">
          {app.customLabel && <button type="button" onClick={() => save('')} className={`${SECONDARY} mr-auto`}>Reset</button>}
          <button type="button" onClick={onClose} className={SECONDARY}>Cancel</button>
          <button type="submit" disabled={!name.trim()} className={PRIMARY}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}

function FolderPicker({ app, onClose, onDone }) {
  const folders = useThemeStore(s => s.homeScreenFolders)
  const [name, setName] = useState('')

  const choose = (folder) => {
    placeInFolder(app.packageId, folder.id)
    onDone(`ADDED TO ${folder.name.toUpperCase()}`)
  }

  const create = (e) => {
    e.preventDefault()
    placeInNewFolder(app.packageId, name)
    onDone('FOLDER CREATED ON HOME')
  }

  const choices = folders.filter(f => !f.apps?.includes(app.packageId))
  return (
    <Dialog title={`Put ${app.label} in a folder`} onClose={onClose}>
      {choices.length > 0 && (
        <div className="max-h-[26vh] overflow-y-auto space-y-1.5">
          {choices.map(folder => (
            <button key={folder.id} type="button" onClick={() => choose(folder)} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs text-left active:scale-[0.98] transition-transform">
              <span className="material-symbols-outlined text-sm text-primary-fixed-dim">folder</span>
              <span className="truncate flex-1">{folder.name}</span>
              <span className="text-[10px] text-on-surface-variant/60">{folder.apps?.length || 0}</span>
            </button>
          ))}
        </div>
      )}
      <form className="flex gap-2" onSubmit={create}>
        <input autoFocus={choices.length === 0} aria-label="New folder name" placeholder="New folder name" value={name} maxLength={30} onChange={e => setName(e.target.value)} className={INPUT} />
        <button type="submit" disabled={!name.trim()} className={PRIMARY}>Create</button>
      </form>
    </Dialog>
  )
}

export default function AppMenuDialogs({ dialog, onClose, onToast }) {
  if (!dialog) return null
  const Body = dialog.type === 'rename' ? RenameDialog : FolderPicker
  const handleDone = (text) => { onToast(text); onClose() }
  return <Body app={dialog.app} onClose={onClose} onDone={handleDone} />
}
