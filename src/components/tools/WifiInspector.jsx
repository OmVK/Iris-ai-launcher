import React, { useState, useCallback } from 'react'
import { getWifiDiagnostics, isNative } from '../LauncherPlugin'
import { rateWifi, wifiSecurityLabel } from '../../utils/networkTools'

const RATING_STYLES = {
  good: { icon: 'verified', color: 'text-emerald-400' },
  warn: { icon: 'help', color: 'text-amber-400' },
  bad: { icon: 'warning', color: 'text-red-400' },
  none: { icon: 'wifi_off', color: 'text-on-surface-variant/60' },
}

function getSignalLabel(rssi) {
  if (!rssi || rssi <= -100) return 'Unknown'
  if (rssi >= -55) return 'Excellent'
  if (rssi >= -67) return 'Good'
  if (rssi >= -75) return 'Fair'
  return 'Weak'
}

function getBandLabel(freq) {
  if (!freq) return '—'
  if (freq >= 5925) return '6 GHz'
  if (freq >= 4900) return '5 GHz'
  return '2.4 GHz'
}

export default function WifiInspector({ glassBg }) {
  const [scanning, setScanning] = useState(false)
  const [scanResult, setScanResult] = useState(null)
  const [error, setError] = useState('')

  const runNetworkScan = useCallback(async () => {
    setScanning(true)
    setError('')
    setScanResult(null)
    try {
      const data = await getWifiDiagnostics()
      if (!data?.supported) {
        setError(data?.error || 'Live Wi-Fi details need the Android app (IRIS APK).')
        return
      }
      setScanResult({ ...data, rating: rateWifi(data) })
    } catch (e) {
      setError(e?.message || 'Could not read network details.')
    } finally {
      setScanning(false)
    }
  }, [])

  return (
    <div className="flex flex-col gap-4 font-mono-data text-xs">
      <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-500/20" style={{ backgroundColor: glassBg }}>
        <div>
          <h3 className="font-bold text-emerald-400 text-xs tracking-wider uppercase">WI-FI &amp; GATEWAY INSPECTOR</h3>
          <p className="text-[11px] text-on-surface-variant/55 mt-0.5">Live Wi-Fi, DNS and router details</p>
        </div>

        <button
          type="button"
          onClick={runNetworkScan}
          disabled={scanning}
          className="px-3 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 font-bold text-[11px] uppercase tracking-wider hover:bg-emerald-500/20 active:scale-95 disabled:opacity-40 transition-colors flex items-center gap-1.5"
        >
          {scanning ? (
            <>
              <span className="w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
              <span>SCANNING</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-sm">wifi_find</span>
              <span>RUN AUDIT</span>
            </>
          )}
        </button>
      </div>

      {!isNative && !error && !scanResult && (
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] text-[11px] text-white/60">
          Connect via the Android IRIS app to read live SSID, signal strength, DNS servers, and gateway port exposure.
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-200">
          {error}
        </div>
      )}

      {scanResult && !scanning && (
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-500/30" style={{ backgroundColor: glassBg }}>
            <div className="flex items-center gap-2.5">
              <span className={`material-symbols-outlined text-2xl ${RATING_STYLES[scanResult.rating.tone].color}`}>
                {RATING_STYLES[scanResult.rating.tone].icon}
              </span>
              <div>
                <span className="text-[10.5px] text-emerald-400/70 uppercase block">Exposure Status</span>
                <span className="text-sm font-bold text-white tracking-wider">{scanResult.rating.label}</span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10.5px] text-on-surface-variant/60 uppercase block">Gateway Latency</span>
              <span className="text-xs font-bold text-emerald-400">
                {scanResult.latencyMs >= 0 ? `${scanResult.latencyMs} ms` : scanResult.isWifi ? 'No reply' : 'N/A'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="p-2.5 rounded-lg border border-white/5" style={{ backgroundColor: glassBg }}>
              <span className="text-[10.5px] text-on-surface-variant/60 uppercase block">Connected SSID</span>
              <span className="font-bold text-white truncate block">{scanResult.ssid}</span>
            </div>
            <div className="p-2.5 rounded-lg border border-white/5" style={{ backgroundColor: glassBg }}>
              <span className="text-[10.5px] text-on-surface-variant/60 uppercase block">Band / Link</span>
              <span className="font-bold text-emerald-400 truncate block">
                {getBandLabel(scanResult.frequencyMhz)}{scanResult.linkSpeedMbps ? ` · ${scanResult.linkSpeedMbps} Mbps` : ''}
              </span>
            </div>
            <div className="p-2.5 rounded-lg border border-white/5" style={{ backgroundColor: glassBg }}>
              <span className="text-[10.5px] text-on-surface-variant/60 uppercase block">Local IPv4</span>
              <span className="font-mono text-on-surface-variant/85">{scanResult.ip}</span>
            </div>
            <div className="p-2.5 rounded-lg border border-white/5" style={{ backgroundColor: glassBg }}>
              <span className="text-[10.5px] text-on-surface-variant/60 uppercase block">Router Gateway</span>
              <span className="font-mono text-on-surface-variant/85">{scanResult.gateway}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-white/5 space-y-2" style={{ backgroundColor: glassBg }}>
            <span className="text-[10.5px] text-on-surface-variant/60 font-bold tracking-widest uppercase block border-b border-white/5 pb-1">
              LIVE LINK DETAILS
            </span>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-on-surface-variant/75">Wi-Fi Security</span>
              <span className={`font-bold ${['OPEN', 'WEP'].includes(scanResult.securityType) ? 'text-red-400' : 'text-white/85'}`}>
                {scanResult.isWifi ? wifiSecurityLabel(scanResult.securityType) : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-on-surface-variant/75">BSSID</span>
              <span className="text-white/85 font-mono">{scanResult.bssid}</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-on-surface-variant/75">DNS Servers</span>
              <span className="text-emerald-400 font-mono truncate max-w-[190px]">
                {Array.isArray(scanResult.dnsServers) && scanResult.dnsServers.length > 0 ? scanResult.dnsServers.join(', ') : 'None reported'}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-on-surface-variant/75">Signal Level</span>
              <span className="text-emerald-400 font-bold">
                {scanResult.isWifi && scanResult.signalStrength < 0
                  ? `${scanResult.signalStrength} dBm (${getSignalLabel(scanResult.signalStrength)})`
                  : 'N/A'}
              </span>
            </div>
          </div>

          {Array.isArray(scanResult.portsScanned) && scanResult.portsScanned.length > 0 && (
            <div className="p-3 rounded-xl border border-white/5 space-y-2" style={{ backgroundColor: glassBg }}>
              <span className="text-[10.5px] text-on-surface-variant/60 font-bold tracking-widest uppercase block border-b border-white/5 pb-1">
                GATEWAY PORT PROBE (LIVE)
              </span>
              <div className="space-y-1">
                {scanResult.portsScanned.map(p => (
                  <div key={p.port} className="flex justify-between items-center text-[11px]">
                    <span className="text-on-surface-variant/75 font-mono">Port {p.port} ({p.service})</span>
                    <span className={`font-bold px-1.5 py-0.5 rounded text-[10.5px] ${
                      p.status === 'OPEN' ? 'text-amber-400 bg-amber-500/10' : 'text-on-surface-variant/60 bg-white/5'
                    }`}>
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
