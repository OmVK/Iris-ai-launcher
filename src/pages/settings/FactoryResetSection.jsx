import { useEffect, useState } from 'react'
import HapticFeedback from '../../utils/HapticFeedback'
import { describeAppsReset } from '../../utils/appsMergeUtils'
import SettingsSection from './SettingsSection'

export default function FactoryResetSection({ expandedSections, toggleSection, onResetApps }) {
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState('')

  useEffect(() => {
    if (!confirming) return undefined
    const timer = setTimeout(() => setConfirming(false), 6000)
    return () => clearTimeout(timer)
  }, [confirming])

  const handleReset = () => {
    if (!confirming) {
      setResult('')
      setConfirming(true)
      return
    }
    setConfirming(false)
    setResult(describeAppsReset(onResetApps()))
    HapticFeedback.success()
  }

  return (
    <SettingsSection title="RESET APPS" icon="settings_backup_restore" sectionKey="factoryReset" expandedSections={expandedSections} toggleSection={toggleSection}>
      <div className="space-y-3">
        <div className="flex justify-between items-center gap-4">
          <div className="font-mono-data text-xs">
            <p className="text-[10px] text-on-surface-variant/40 uppercase">EMPTIES HOME, SHOWS HIDDEN APPS AND RESTORES ICONS AND NAMES. NO APP IS UNINSTALLED.</p>
            {confirming && (
              <p className="text-[10px] text-amber mt-1 uppercase animate-pulse">CONFIRM: TAP AGAIN TO RESET</p>
            )}
            {result && <p className="text-[11px] text-primary-fixed-dim mt-1" role="status">{result}</p>}
          </div>
          <button onClick={handleReset}
            className={`min-h-[40px] px-3 py-1.5 rounded font-bold active:scale-95 transition-transform text-[10.5px] shrink-0 ${
              confirming
                ? 'bg-error-container/20 border border-error/30 text-error animate-pulse'
                : 'bg-primary-fixed-dim/20 border border-primary-fixed-dim/40 text-primary-fixed-dim'
            }`}>
            {confirming ? 'CONFIRM RESET' : 'RESET APPS'}
          </button>
        </div>
      </div>
    </SettingsSection>
  )
}
