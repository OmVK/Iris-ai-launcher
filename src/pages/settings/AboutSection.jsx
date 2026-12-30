/* global __IRIS_BUILD_TIME__ */
import { useState, useEffect, useRef, useCallback } from 'react'
import SettingsSection from './SettingsSection'
import {
  getDeviceOemInfo,
  getSystemInfo,
  fetchNativeJson,
  downloadAndInstallUpdate,
  getInstalledApkSha256,
  addUpdateProgressListener,
  isNative
} from '../../components/LauncherPlugin'
import { APP_VERSION } from '../../utils/constants'
import { GITHUB_LATEST_RELEASE_API, parseGithubRelease } from '../../utils/updateChecker'

export default function AboutSection({ expandedSections, toggleSection, onTriggerFeatureTour }) {
  const [deviceInfo, setDeviceInfo] = useState(null)
  const [_tapCount, setTapCount] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [updateInfo, setUpdateInfo] = useState(null)
  const [updateStatus, setUpdateStatus] = useState('')
  const [downloadProgress, setDownloadProgress] = useState(null)
  const tapTimerRef = useRef(null)

  useEffect(() => {
    const load = async () => {
      try {
        const oem = await getDeviceOemInfo()
        let sysInfo = null
        if (isNative) sysInfo = await getSystemInfo()
        setDeviceInfo({ ...oem, sysInfo })
      } catch (e) {
        console.warn('Failed to load device info:', e)
      }
    }
    load()
    return addUpdateProgressListener((pct) => setDownloadProgress(pct))
  }, [])

  const handleVersionTap = () => {
    setTapCount(prev => {
      const next = prev + 1
      if (next >= 7) {
        setTapCount(0)
        if (onTriggerFeatureTour) onTriggerFeatureTour()
        return 0
      }
      if (next === 3) {
        setShowHint(true)
        setTimeout(() => setShowHint(false), 2000)
      }
      clearTimeout(tapTimerRef.current)
      tapTimerRef.current = setTimeout(() => setTapCount(0), 1500)
      return next
    })
  }

  const handleCheckUpdates = useCallback(async () => {
    if (checkingUpdate) return
    setCheckingUpdate(true)
    setUpdateStatus('Checking GitHub Releases...')
    setUpdateInfo(null)
    try {
      let json = null
      if (isNative) {
        json = await fetchNativeJson(GITHUB_LATEST_RELEASE_API)
      }
      if (!json) {
        const res = await fetch(GITHUB_LATEST_RELEASE_API, {
          headers: { Accept: 'application/vnd.github+json' }
        })
        if (res.ok) json = await res.json()
      }
      const buildTime = typeof __IRIS_BUILD_TIME__ !== 'undefined' ? __IRIS_BUILD_TIME__ : ''
      const parsed = parseGithubRelease(json, APP_VERSION, buildTime, await getInstalledApkSha256())
      if (!parsed) {
        setUpdateStatus('Unable to check updates right now.')
      } else if (parsed.hasUpdate) {
        setUpdateInfo(parsed)
        setUpdateStatus(parsed.isPatch
          ? `Patch update available for v${parsed.latestVersion}`
          : `Update available: v${parsed.latestVersion}`)
      } else {
        setUpdateStatus(`You are up to date (v${APP_VERSION})`)
      }
    } catch {
      setUpdateStatus('Network error while checking updates.')
    } finally {
      setCheckingUpdate(false)
    }
  }, [checkingUpdate])

  const handleInstallUpdate = useCallback(async () => {
    if (!updateInfo?.apkUrl) {
      if (updateInfo?.htmlUrl) window.open(updateInfo.htmlUrl, '_blank', 'noopener,noreferrer')
      return
    }
    if (!isNative) {
      window.open(updateInfo.apkUrl, '_blank', 'noopener,noreferrer')
      return
    }
    setDownloadProgress(0)
    setUpdateStatus('Downloading APK update...')
    const res = await downloadAndInstallUpdate(updateInfo.apkUrl)
    setDownloadProgress(null)
    if (res?.permissionRequired) {
      setUpdateStatus('Allow "Install unknown apps" for IRIS, then tap Download & Install again.')
    } else if (res?.started) {
      setUpdateStatus('Installer opened — follow the Android prompt to finish updating.')
    } else {
      setUpdateStatus(res?.error || 'Download failed. Try opening GitHub Release.')
    }
  }, [updateInfo])

  return (
    <SettingsSection title="ABOUT IRIS LAUNCHER" icon="info" sectionKey="about" expandedSections={expandedSections} toggleSection={toggleSection}>
      <div className="space-y-3 font-mono-data text-xs">
        <div className="flex flex-col gap-2">
          <Row label="App" value="Stitch IRIS AI Launcher" />
          <div className="flex items-center justify-between gap-2 cursor-pointer select-none" onClick={handleVersionTap}>
            <span className="text-on-surface-variant/40 text-[9px] uppercase shrink-0">Version</span>
            <span className="text-on-surface-variant text-right text-[10px] break-all hover:text-cyan-400 transition-colors">v{APP_VERSION}</span>
          </div>
          {showHint && (
            <p className="font-mono-data text-[8px] text-cyan-400/50 text-center animate-pulse">Keep tapping...</p>
          )}
          <Row label="Platform" value={isNative ? `Android ${deviceInfo?.sdkVersion || '—'}` : 'Web Browser'} />
          {deviceInfo && (
            <>
              <Row label="Device" value={`${deviceInfo.manufacturer || '—'} ${deviceInfo.model || '—'}`} />
              {deviceInfo.sysInfo?.screenResolution && <Row label="Screen" value={deviceInfo.sysInfo.screenResolution} />}
              {deviceInfo.sysInfo?.totalStorage && <Row label="Storage" value={deviceInfo.sysInfo.totalStorage} />}
            </>
          )}
          {!isNative && (
            <Row label="User Agent" value={navigator.userAgent.substring(0, 60) + '...'} />
          )}
        </div>

        <div className="pt-2 border-t border-white/5 space-y-2">
          <button
            type="button"
            onClick={handleCheckUpdates}
            disabled={checkingUpdate || downloadProgress !== null}
            className="w-full py-2 px-3 rounded-xl bg-primary-fixed/15 hover:bg-primary-fixed/25 border border-primary-fixed/35 text-primary-fixed text-[10px] font-bold tracking-wider uppercase transition-all disabled:opacity-50"
          >
            {checkingUpdate ? 'CHECKING...' : 'CHECK FOR UPDATES'}
          </button>

          {onTriggerFeatureTour && (
            <button
              type="button"
              onClick={onTriggerFeatureTour}
              className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 text-[10px] font-bold tracking-wider uppercase transition-all"
            >
              REPLAY FEATURE TOUR
            </button>
          )}

          {updateStatus && (
            <p className="text-[9.5px] text-white/75 leading-snug">{updateStatus}</p>
          )}

          {downloadProgress !== null && (
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-primary-fixed transition-all duration-150"
                style={{ width: `${Math.max(4, Math.min(100, downloadProgress))}%` }}
              />
            </div>
          )}

          {updateInfo?.hasUpdate && (
            <div className="p-2.5 rounded-xl bg-primary-fixed/[0.06] border border-primary-fixed/30 space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-primary-fixed font-bold">v{updateInfo.latestVersion}</span>
                {updateInfo.apkSizeMb && <span className="text-white/50">{updateInfo.apkSizeMb}</span>}
              </div>
              {updateInfo.releaseNotes && (
                <p className="text-[9.5px] text-white/65 font-sans line-clamp-4 whitespace-pre-line">
                  {updateInfo.releaseNotes}
                </p>
              )}
              <button
                type="button"
                onClick={handleInstallUpdate}
                disabled={downloadProgress !== null}
                className="w-full py-1.5 px-3 rounded-lg bg-primary-fixed text-black text-[10px] font-bold uppercase tracking-wider hover:bg-primary-fixed/90 transition-all disabled:opacity-50"
              >
                {downloadProgress !== null ? `DOWNLOADING ${downloadProgress}%` : (updateInfo.isPatch ? 'DOWNLOAD & INSTALL PATCH' : 'DOWNLOAD & INSTALL APK')}
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-white/5 pt-3">
          <p className="text-[9px] text-on-surface-variant/40 uppercase leading-relaxed border-l-2 border-primary-fixed-dim/30 pl-2">
            IRIS is an AI-powered Android launcher with offline voice assistance, cybersecurity tools, and deep system integration.
          </p>
        </div>
      </div>
    </SettingsSection>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-on-surface-variant/40 text-[9px] uppercase shrink-0">{label}</span>
      <span className="text-on-surface-variant text-right text-[10px] break-all">{value}</span>
    </div>
  )
}
