import React, { useState, useMemo, useEffect } from 'react'
import { useAppsStore } from '../../stores/appsStore'
import { openAppSettings, getAppsPermissionsAudit, isNative } from '../LauncherPlugin'
import HudFallbackIcon from '../HudFallbackIcon'

const SENSITIVE_PERMISSIONS = [
  { key: 'camera', label: 'CAM', icon: 'photo_camera', risk: 25 },
  { key: 'microphone', label: 'MIC', icon: 'mic', risk: 25 },
  { key: 'location', label: 'GPS', icon: 'location_on', risk: 20 },
  { key: 'contacts', label: 'CONTACTS', icon: 'contacts', risk: 15 },
  { key: 'sms', label: 'SMS', icon: 'sms', risk: 20 },
  { key: 'phone', label: 'PHONE', icon: 'call', risk: 15 },
  { key: 'storage', label: 'STORAGE', icon: 'folder', risk: 10 },
]

const EMPTY_APPS = []

export default function AppPermissionAuditor({ glassBg }) {
  const installedApps = useAppsStore(s => s.installedApps) || EMPTY_APPS
  const [filter, setFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [auditMap, setAuditMap] = useState(null)
  const [loading, setLoading] = useState(isNative)
  const [supported, setSupported] = useState(isNative)

  useEffect(() => {
    if (!isNative) {
      setLoading(false)
      setSupported(false)
      return
    }
    let cancelled = false
    const packages = installedApps.map(a => a?.packageId).filter(Boolean)
    if (packages.length === 0) {
      setAuditMap({})
      setLoading(false)
      return
    }
    setLoading(true)
    getAppsPermissionsAudit(packages)
      .then((res) => {
        if (cancelled) return
        if (!res?.supported) {
          setSupported(false)
          setAuditMap({})
        } else {
          setSupported(true)
          setAuditMap(res.permissions || {})
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSupported(false)
          setAuditMap({})
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [installedApps])

  const auditedApps = useMemo(() => {
    const map = auditMap || {}
    return installedApps.map(app => {
      const grantedPerms = Array.isArray(map[app.packageId]) ? map[app.packageId] : []
      const riskScore = Math.min(
        100,
        grantedPerms.reduce((acc, permKey) => {
          const item = SENSITIVE_PERMISSIONS.find(p => p.key === permKey)
          return acc + (item ? item.risk : 0)
        }, 0)
      )

      let riskLevel = 'LOW'
      if (riskScore >= 60) riskLevel = 'CRITICAL'
      else if (riskScore >= 40) riskLevel = 'HIGH'
      else if (riskScore >= 20) riskLevel = 'MEDIUM'

      return {
        ...app,
        permissions: grantedPerms,
        riskScore,
        riskLevel
      }
    }).sort((a, b) => b.riskScore - a.riskScore)
  }, [installedApps, auditMap])

  const stats = useMemo(() => {
    const critical = auditedApps.filter(a => a.riskLevel === 'CRITICAL').length
    const high = auditedApps.filter(a => a.riskLevel === 'HIGH').length
    const medium = auditedApps.filter(a => a.riskLevel === 'MEDIUM').length
    const low = auditedApps.filter(a => a.riskLevel === 'LOW').length
    return { total: auditedApps.length, critical, high, medium, low }
  }, [auditedApps])

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase()
    return auditedApps.filter(app => {
      const displayName = (app.name || app.label || '').toLowerCase()
      const pkg = (app.packageId || '').toLowerCase()
      const matchSearch = !q || displayName.includes(q) || pkg.includes(q)
      if (!matchSearch) return false
      if (filter === 'CRITICAL') return app.riskLevel === 'CRITICAL'
      if (filter === 'HIGH') return app.riskLevel === 'HIGH' || app.riskLevel === 'CRITICAL'
      if (filter === 'SAFE') return app.riskLevel === 'LOW'
      return true
    })
  }, [auditedApps, search, filter])

  const handleOpenInfo = async (pkg) => {
    try {
      await openAppSettings(pkg)
    } catch (e) {
      console.warn('Could not open app info for:', pkg, e)
    }
  }

  return (
    <div className="flex flex-col gap-4 font-mono-data">
      {!supported && !loading && (
        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-200">
          Real permission auditing requires Android. Install the IRIS APK on a device to read actual PackageManager grants.
        </div>
      )}

      <div className="grid grid-cols-4 gap-2 text-center p-3 rounded-xl border border-sky-500/20" style={{ backgroundColor: glassBg }}>
        <div>
          <span className="text-[9px] text-on-surface-variant/60 uppercase block">Total</span>
          <span className="text-sm font-bold text-sky-400">{stats.total}</span>
        </div>
        <div>
          <span className="text-[9px] text-red-400/80 uppercase block">Critical</span>
          <span className="text-sm font-bold text-red-400">{stats.critical}</span>
        </div>
        <div>
          <span className="text-[9px] text-amber-400/80 uppercase block">High</span>
          <span className="text-sm font-bold text-amber-400">{stats.high}</span>
        </div>
        <div>
          <span className="text-[9px] text-emerald-400/80 uppercase block">Low</span>
          <span className="text-sm font-bold text-emerald-400">{stats.low}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Filter package or app name..."
          aria-label="Filter audited apps"
          className="w-full bg-black/40 border border-outline-variant/30 rounded-lg px-3 py-2 text-xs text-on-surface-variant focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
        />

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {['ALL', 'CRITICAL', 'HIGH', 'SAFE'].map(f => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-md text-[10px] font-bold tracking-wider transition-colors ${
                filter === f
                  ? 'bg-sky-500/20 border border-sky-400 text-sky-300'
                  : 'bg-black/20 border border-white/10 text-on-surface-variant/60 hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 max-h-[380px] overflow-y-auto no-scrollbar pr-1">
        {loading ? (
          <div className="text-center py-8 text-sky-300/70 text-xs">
            Reading granted permissions from Android PackageManager...
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="text-center py-8 text-on-surface-variant/50 text-xs">
            No matching applications found.
          </div>
        ) : (
          filteredApps.map(app => {
            const displayName = app.name || app.label || app.packageId
            return (
              <div
                key={app.packageId}
                style={{ backgroundColor: glassBg }}
                className="flex items-center justify-between p-3 rounded-xl border border-white/5 hover:border-sky-500/30 transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {app.icon ? (
                    <img src={app.icon} alt={displayName} className="w-8 h-8 rounded-lg object-cover" />
                  ) : (
                    <HudFallbackIcon name={displayName} className="w-8 h-8 rounded-lg text-sky-400" />
                  )}

                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate max-w-[140px]">{displayName}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-widest uppercase ${
                        app.riskLevel === 'CRITICAL' ? 'bg-red-500/20 border border-red-500/40 text-red-400' :
                        app.riskLevel === 'HIGH' ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300' :
                        app.riskLevel === 'MEDIUM' ? 'bg-yellow-500/10 border border-yellow-500/30 text-yellow-300' :
                        'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                      }`}>
                        {app.riskLevel}
                      </span>
                    </div>

                    <span className="text-[9px] text-on-surface-variant/50 truncate max-w-[180px]">{app.packageId}</span>

                    <div className="flex flex-wrap gap-1 mt-1">
                      {app.permissions.length === 0 ? (
                        <span className="text-[9px] text-emerald-400/70 uppercase">NO SENSITIVE GRANTS</span>
                      ) : (
                        app.permissions.map(permKey => {
                          const meta = SENSITIVE_PERMISSIONS.find(p => p.key === permKey)
                          return (
                            <span key={permKey} className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[9px] text-on-surface-variant/75">
                              <span className="material-symbols-outlined text-[10px] text-sky-400">{meta?.icon}</span>
                              <span>{meta?.label || permKey}</span>
                            </span>
                          )
                        })
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenInfo(app.packageId)}
                  className="px-2.5 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-[10px] font-bold uppercase tracking-wider hover:bg-sky-500/20 active:scale-95 transition-colors ml-2 shrink-0"
                >
                  Inspect
                </button>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
