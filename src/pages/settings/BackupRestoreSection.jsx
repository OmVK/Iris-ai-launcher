import { useState, useCallback, useRef, useEffect } from 'react'
import SettingsSection from './SettingsSection'
import AutoBackupPanel from './AutoBackupPanel'
import { exportBackup, exportEncryptedBackup, importBackup, resetToDefaults } from '../../utils/BackupManager'

export default function BackupRestoreSection({ expandedSections, toggleSection, onReset: _onReset }) {
  const [status, setStatus] = useState(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetCountdown, setResetCountdown] = useState(0)
  const [encryptExport, setEncryptExport] = useState(false)
  const [exportPassword, setExportPassword] = useState('')
  const [pendingEncryptedText, setPendingEncryptedText] = useState(null)
  const [importPassword, setImportPassword] = useState('')
  const fileInputRef = useRef(null)
  const statusTimerRef = useRef(null)

  const showTransientStatus = useCallback((msg, ms = 5000) => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    setStatus(msg)
    if (ms > 0) {
      statusTimerRef.current = setTimeout(() => {
        statusTimerRef.current = null
        setStatus(null)
      }, ms)
    }
  }, [])

  useEffect(() => () => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
  }, [])

  const handleExport = useCallback(async () => {
    if (encryptExport && exportPassword.length < 6) {
      showTransientStatus('ENCRYPTED EXPORT REQUIRES A 6+ CHARACTER PASSWORD', 4000)
      return
    }
    showTransientStatus(encryptExport ? 'ENCRYPTING & EXPORTING...' : 'EXPORTING...', 0)
    try {
      const result = encryptExport
        ? await exportEncryptedBackup(exportPassword)
        : await exportBackup()
      if (result.success) {
        showTransientStatus(`EXPORTED${result.encrypted ? ' (ENCRYPTED)' : ''}: ${result.path} (${(result.size / 1024).toFixed(1)}KB)${result.missing?.length > 0 ? ` — WITHOUT YOUR ${result.missing.join(' AND ').toUpperCase()}` : ''}`, result.missing?.length > 0 ? 9000 : 5000)
        if (encryptExport) setExportPassword('')
      } else {
        showTransientStatus(`EXPORT FAILED: ${result.error}`)
      }
    } catch (e) {
      showTransientStatus(`EXPORT FAILED: ${e.message}`)
    }
  }, [encryptExport, exportPassword, showTransientStatus])

  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const runImport = useCallback(async (text, password) => {
    showTransientStatus(password ? 'DECRYPTING & IMPORTING...' : 'IMPORTING...', 0)
    try {
      const result = await importBackup(text, password ? { password } : undefined)
      if (result.needsPassword) {
        setPendingEncryptedText(text)
        setImportPassword('')
        showTransientStatus('ENCRYPTED BACKUP DETECTED — ENTER PASSWORD TO DECRYPT', 0)
        return
      }
      if (result.success) {
        setPendingEncryptedText(null)
        setImportPassword('')
        showTransientStatus(result.failedCount > 0 ? `${result.failedCount} ITEM(S) COULD NOT BE RESTORED — RESTARTING...` : 'IMPORT COMPLETE — RESTARTING...', 0)
        setTimeout(() => window.location.reload(), result.failedCount > 0 ? 4000 : 1500)
      } else {
        showTransientStatus(`IMPORT FAILED: ${result.error}`)
      }
    } catch (err) {
      showTransientStatus(`IMPORT FAILED: ${err.message}`)
    }
  }, [showTransientStatus])

  const handleFileChange = useCallback(async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPendingEncryptedText(null)
    setImportPassword('')
    try {
      const text = await file.text()
      await runImport(text)
    } catch (err) {
      showTransientStatus(`IMPORT FAILED: ${err.message}`)
    }
    e.target.value = ''
  }, [runImport, showTransientStatus])

  const handleReset = useCallback(async () => {
    if (!confirmReset) {
      setConfirmReset(true)
      let countdown = 5
      setResetCountdown(countdown)
      const timer = setInterval(() => {
        countdown--
        setResetCountdown(countdown)
        if (countdown <= 0) {
          clearInterval(timer)
          setConfirmReset(false)
        }
      }, 1000)
      return
    }

    setStatus('RESETTING TO DEFAULTS...')
    try {
      const result = await resetToDefaults()
      if (result.success) {
        setStatus('RESET COMPLETE — RESTARTING...')
        setTimeout(() => {
          window.location.reload()
        }, 1500)
      }
    } catch (e) {
      setStatus(`RESET FAILED: ${e.message}`)
    }
  }, [confirmReset])

  return (
    <SettingsSection title="BACKUP & RESTORE" icon="backup" sectionKey="backupRestore" expandedSections={expandedSections} toggleSection={toggleSection}>
      <div className="space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-white/70 font-mono-data">EXPORT CONFIG</p>
              <p className="text-[11px] text-white/30 font-mono-data">Save settings, layout, Copilot settings and your wallpaper photo. Turn on the password to also save tasks, notes, chats, memories, Secure Files and your Copilot name and bio. Automatic sending, API keys, private photos and videos are not included.</p>
            </div>
            <button type="button" onClick={handleExport} className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[rgba(var(--primary-rgb),0.15)] text-[var(--primary-color)] text-[11px] font-mono-data hover:bg-[rgba(var(--primary-rgb),0.25)]">
              {encryptExport ? 'ENCRYPT & EXPORT' : 'EXPORT'}
            </button>
          </div>
          <label className="min-h-[40px] flex items-center gap-2 text-[11px] text-white/50 font-mono-data cursor-pointer select-none">
            <input
              type="checkbox"
              checked={encryptExport}
              onChange={(e) => {
                setEncryptExport(e.target.checked)
                if (!e.target.checked) setExportPassword('')
              }}
              className="accent-[var(--primary-color)]"
            />
            <span>Encrypt backup with password (AES-256-GCM)</span>
          </label>
          {encryptExport && (
            <input
              type="password"
              value={exportPassword}
              onChange={(e) => setExportPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              aria-label="Backup encryption password"
              className="min-h-[40px] w-full px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-white font-mono-data placeholder:text-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70"
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-white/70 font-mono-data">IMPORT CONFIG</p>
              <p className="text-[11px] text-white/30 font-mono-data">Restore from a plain or encrypted backup file</p>
            </div>
            <button type="button" onClick={handleImportClick} className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/5 text-white/50 text-[11px] font-mono-data hover:bg-white/10">
              IMPORT
            </button>
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              accept=".json"
              onChange={handleFileChange}
            />
          </div>
          {pendingEncryptedText && (
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={importPassword}
                onChange={(e) => setImportPassword(e.target.value)}
                placeholder="Enter backup password"
                aria-label="Backup decryption password"
                className="min-h-[40px] flex-1 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-white font-mono-data placeholder:text-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70"
              />
              <button
                type="button"
                onClick={() => runImport(pendingEncryptedText, importPassword)}
                disabled={!importPassword}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[rgba(var(--primary-rgb),0.15)] text-[var(--primary-color)] text-[11px] font-mono-data hover:bg-[rgba(var(--primary-rgb),0.25)] disabled:opacity-40"
              >
                DECRYPT
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingEncryptedText(null)
                  setImportPassword('')
                  setStatus(null)
                }}
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-white/5 text-white/50 text-[11px] font-mono-data hover:bg-white/10"
              >
                CANCEL
              </button>
            </div>
          )}
        </div>

        <div className="h-px bg-white/5" />

        <AutoBackupPanel />

        <div className="h-px bg-white/5" />

        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-red-400 font-mono-data">FACTORY RESET</p>
            <p className="text-[11px] text-white/30 font-mono-data">Resets settings only. Your files, chats, notes, tasks, apps and API keys stay.</p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-[11px] font-mono-data transition-all ${confirmReset
              ? 'bg-red-500/20 text-red-400 animate-pulse'
              : 'bg-white/5 text-white/40 hover:bg-red-500/10 hover:text-red-400'
              }`}
          >
            {confirmReset ? `CONFIRM (${resetCountdown}s)` : 'RESET'}
          </button>
        </div>

        {status && (
          <div role="status" aria-live="polite" className="text-[11px] text-white/40 font-mono-data p-2 rounded-lg bg-white/5 animate-in fade-in">
            {status}
          </div>
        )}
      </div>
    </SettingsSection>
  )
}
