import { useEffect, useState } from 'react'
import { SettingOptionGrid } from './SettingControls'
import { isNative } from '../../components/LauncherPlugin'
import { AUTO_BACKUP_CHOICES, nextBackupAt } from '../../utils/backupSchedule'
import { AUTO_BACKUP_EVENT, backUpNow, chooseBackupFolder, readAutoBackup, setBackupPassword, updateAutoBackup } from '../../utils/autoBackup'

const BUTTON = 'min-h-[40px] px-3 py-1.5 rounded-lg bg-[rgba(var(--primary-rgb),0.15)] text-[var(--primary-color)] text-[11px] font-mono-data disabled:opacity-40'
const HINT = 'text-[11px] text-white/45 font-mono-data'

const day = (time) => new Date(time).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function AutoBackupPanel() {
  const [state, setState] = useState(readAutoBackup)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const refresh = () => setState(readAutoBackup())
    window.addEventListener(AUTO_BACKUP_EVENT, refresh)
    return () => window.removeEventListener(AUTO_BACKUP_EVENT, refresh)
  }, [])

  const run = async (task) => {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(e?.message || 'That did not work. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const chooseInterval = (interval) => run(async () => {
    if (interval !== 'OFF' && !readAutoBackup().folder && !await chooseBackupFolder()) return
    updateAutoBackup({ interval })
    if (interval !== 'OFF' && !readAutoBackup().lastAt) await backUpNow()
  })

  const changeFolder = () => run(async () => {
    if (await chooseBackupFolder()) await backUpNow()
  })

  const savePassword = (value) => run(async () => {
    await setBackupPassword(value)
    setPassword('')
    if (value) await backUpNow()
  })

  if (!isNative) return null
  const isOn = state.interval !== 'OFF'
  const message = error || state.lastError

  return (
    <div className="space-y-2" data-auto-backup>
      <p className="text-xs text-white/70 font-mono-data">AUTOMATIC BACKUP</p>
      <p className={HINT}>IRIS keeps one automatic backup. When a new one is safely saved, the old one is deleted. Backups you export yourself are never deleted.</p>
      <fieldset disabled={busy} className={busy ? 'opacity-50' : ''}>
        <SettingOptionGrid options={AUTO_BACKUP_CHOICES} value={state.interval} onChange={chooseInterval} columns={4} />
      </fieldset>

      {isOn && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className={`${HINT} min-w-0 truncate`}>Folder: {state.folderName}</p>
            <button type="button" disabled={busy} onClick={changeFolder} className={`${BUTTON} shrink-0`}>CHANGE</button>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className={HINT}>
              {state.lastAt ? `Last: ${day(state.lastAt)}. Next: ${day(nextBackupAt(state.interval, state.lastAt))}.` : 'No automatic backup yet.'}
            </p>
            <button type="button" disabled={busy} onClick={() => run(backUpNow)} className={`${BUTTON} shrink-0`}>{busy ? 'SAVING...' : 'BACK UP NOW'}</button>
          </div>

          <p className={HINT}>
            {state.encrypted
              ? 'Protected with your password. Includes tasks, notes, chats, memories and Secure Files. Without the password it cannot be opened.'
              : 'Includes settings and layout only. Set a password to also save tasks, notes, chats, memories and Secure Files.'}
            {' '}Private photos and videos are never included.
          </p>
          {state.encrypted ? (
            <button type="button" disabled={busy} onClick={() => savePassword('')} className={BUTTON}>REMOVE PASSWORD</button>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); savePassword(password) }} className="flex gap-2">
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                aria-label="Automatic backup password"
                className="min-h-[40px] flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-white font-mono-data placeholder:text-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70"
              />
              <button type="submit" disabled={busy || password.length < 6} className={`${BUTTON} shrink-0`}>SET</button>
            </form>
          )}
        </>
      )}

      {isOn && state.files.length > 1 && <p className={HINT}>An older automatic backup could not be deleted. IRIS will try again next time.</p>}
      {message && <p role="alert" className="text-[11px] text-amber-300 font-mono-data">{message}</p>}
    </div>
  )
}
