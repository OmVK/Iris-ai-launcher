import { useState, useCallback } from 'react'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { useAppStore } from '../stores/appStore'
import { getDeviceSecurityPosture } from './LauncherPlugin'
import { hasVaultPin } from '../utils/vaultPin'
import { THREAT_DIR } from '../utils/vaultMedia'
import { assessVault, getFailedUnlocks } from '../utils/securityAudit'

const STORAGE_KEY = 'iris_security_log'

function getSecurityLog() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : { lastScan: null, threats: [], score: 100 }
  } catch {
    return { lastScan: null, threats: [], score: 100 }
  }
}

function saveSecurityLog(log) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(log))
}

async function countIntruderPhotos() {
  try {
    const { files } = await Filesystem.readdir({ path: THREAT_DIR, directory: Directory.Data })
    return files.filter(f => /^(Private_)?Threat_.*\.(txt|enc)$/.test(f.name)).length
  } catch {
    return 0
  }
}

export default function ThreatDashboard({ glassBg, onTriggerVault }) {
  const [scanning, setScanning] = useState(false)
  const [scanResults, setScanResults] = useState(null)
  const [securityLog, setSecurityLog] = useState(getSecurityLog)
  const { lockedApps, setVaultTab } = useAppStore()

  const runSecurityScan = useCallback(async () => {
    setScanning(true)

    try {
      const [photoCount, posture] = await Promise.all([countIntruderPhotos(), getDeviceSecurityPosture()])
      const failedUnlocks = getFailedUnlocks()
      const hasPin = hasVaultPin()
      const { threats, score } = assessVault({
        failedUnlocks, photoCount, hasPin, posture,
        lockedCount: lockedApps.length,
        storageNames: Object.keys(localStorage),
      })
      const info = {
        failedUnlocks: failedUnlocks.length,
        intruderPhotos: photoCount,
        lastFailed: failedUnlocks.length ? new Date(failedUnlocks[failedUnlocks.length - 1]).toLocaleDateString() : 'None',
        personalPin: hasPin ? 'YES' : 'NO',
        lockedApps: lockedApps.length,
        screenLock: posture ? (posture.isScreenLockSecure ? 'YES' : 'NO') : 'Not checked',
      }
      const results = { threats, info, score, photoCount, timestamp: new Date().toISOString() }
      setScanResults(results)

      const log = getSecurityLog()
      log.lastScan = results.timestamp
      log.threats = threats
      log.score = score
      saveSecurityLog(log)
      setSecurityLog(log)
    } catch (e) {
      console.error('Security scan failed:', e)
    }
    setScanning(false)
  }, [lockedApps])

  const score = scanResults?.score ?? (securityLog.lastScan ? securityLog.score : null)
  const scoreColor = score === null ? '#94a3b8'
    : score >= 80 ? '#39ff14'
    : score >= 50 ? '#facc15'
    : '#ef4444'

  const severityColor = { critical: '#ef4444', high: '#f97316', medium: '#facc15', low: '#6b7280' }

  return (
    <div className="space-y-4">
      {/* Score Card */}
      <div className="flex items-center gap-4 p-4 rounded-xl border border-white/10" style={{ backgroundColor: glassBg }}>
        <div className="relative w-16 h-16">
          <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
            <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="2.5" />
            <circle cx="18" cy="18" r="16" fill="none" stroke={scoreColor} strokeWidth="2.5"
              strokeDasharray={`${(score ?? 0) * 1.005} 100`}
              strokeLinecap="round" className="transition-all duration-1000" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-mono-data text-sm font-bold" style={{ color: scoreColor }}>
            {score ?? '--'}
          </span>
        </div>
        <div className="flex-1">
          <p className="font-mono-data text-[11px] text-white/60 uppercase tracking-widest">Security Score</p>
          <p className="font-mono-data text-xs text-white/90 mt-0.5">
            {scanResults ? `${scanResults.threats.length} issue(s) detected` : securityLog.lastScan ? `Last scan: ${new Date(securityLog.lastScan).toLocaleDateString()}` : 'No scans yet'}
          </p>
        </div>
        <button onClick={runSecurityScan} disabled={scanning}
          className="px-3 py-1.5 rounded-lg border border-[#00f2ff]/30 text-[#00f2ff] font-mono-data text-[10.5px] uppercase tracking-wider hover:bg-[#00f2ff]/10 active:scale-95 transition-all disabled:opacity-40">
          {scanning ? 'SCANNING...' : 'RUN SCAN'}
        </button>
      </div>

      {/* Scan Results */}
      {scanResults && (
        <>
          {/* Device Info */}
          <div className="p-3 rounded-xl border border-white/10" style={{ backgroundColor: glassBg }}>
            <p className="font-mono-data text-[10.5px] text-white/40 uppercase tracking-widest mb-2">Vault Status</p>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(scanResults.info).map(([key, val]) => (
                <div key={key} className="flex justify-between text-[10.5px] font-mono-data">
                  <span className="text-white/40 uppercase">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                  <span className={`font-bold ${val === 'YES' ? 'text-[#39ff14]' : val === 'NO' ? 'text-red-400' : 'text-white/70'}`}>{val}</span>
                </div>
              ))}
            </div>
          </div>

          {scanResults.photoCount > 0 && onTriggerVault && (
            <button onClick={() => { setVaultTab('THREATS'); onTriggerVault() }}
              className="w-full py-2 rounded-lg border border-[#00f2ff]/30 text-[#00f2ff] font-mono-data text-[10.5px] uppercase tracking-wider active:scale-95 transition-all">
              View photos in vault
            </button>
          )}

          {/* Threats */}
          {scanResults.threats.length > 0 && (
            <div className="space-y-2">
              <p className="font-mono-data text-[10.5px] text-white/40 uppercase tracking-widest">Detected Issues</p>
              {scanResults.threats.map(threat => (
                <div key={threat.id} className="flex items-start gap-3 p-3 rounded-xl border border-white/10" style={{ backgroundColor: glassBg }}>
                  <span className="material-symbols-outlined text-sm mt-0.5" style={{ color: severityColor[threat.severity] }}>{threat.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-data text-[11px] text-white/90 font-bold">{threat.title}</span>
                      <span className="font-mono-data text-[10px] uppercase px-1.5 py-0.5 rounded" style={{ backgroundColor: severityColor[threat.severity] + '20', color: severityColor[threat.severity] }}>{threat.severity}</span>
                    </div>
                    <p className="font-mono-data text-[10.5px] text-white/50 mt-0.5">{threat.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {scanResults.threats.length === 0 && (
            <div className="p-4 rounded-xl border border-[#39ff14]/20 text-center" style={{ backgroundColor: glassBg }}>
              <span className="material-symbols-outlined text-[#39ff14] text-2xl">verified_user</span>
              <p className="font-mono-data text-[11px] text-[#39ff14] mt-2 uppercase tracking-widest">No Issues Found In These Checks</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
