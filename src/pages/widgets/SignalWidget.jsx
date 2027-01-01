import React, { useState, useEffect, memo } from 'react'
import { Device } from '@capacitor/device'
import { getSystemStats, getSignalLevel } from '../../components/LauncherPlugin'
import PowerSaveManager from '../../utils/PowerSaveManager'
import { usePowerStore } from '../../stores/powerStore'

const SignalWidget = memo(function SignalWidget({ isAppActive = true }) {
  const powerSaveMode = usePowerStore((s) => s.powerSaveMode)
  const [battery, setBattery] = useState(null)
  const [isCharging, setIsCharging] = useState(false)
  const [netType, setNetType] = useState('--')
  const [activeSignalBars, setActiveSignalBars] = useState(null)
  const [ram, setRam] = useState({ used: 0, total: 0 })

  useEffect(() => {
    if (!isAppActive) return undefined
    let cancelled = false

    const fetchBatteryAndRam = async () => {
      try {
        const stats = await getSystemStats()
        if (!cancelled && stats?.memTotal) {
          setRam({ used: stats.memUsed, total: stats.memTotal })
        }
      } catch {}

      try {
        const info = await Device.getBatteryInfo()
        if (!cancelled && info.batteryLevel !== undefined) {
          setBattery(Math.round(info.batteryLevel * 100))
          if (info.isCharging !== undefined) setIsCharging(info.isCharging)
          return
        }
      } catch {}

      try {
        if (navigator.getBattery) {
          const bat = await navigator.getBattery()
          if (!cancelled) {
            setBattery(Math.round(bat.level * 100))
            setIsCharging(bat.charging || false)
          }
        }
      } catch {}
    }

    const updateNetwork = async () => {
      const signal = await getSignalLevel()
      if (cancelled) return
      setNetType(!navigator.onLine ? 'OFFLINE' : signal?.type || 'ONLINE')
      setActiveSignalBars(signal?.level ?? null)
    }

    updateNetwork()
    fetchBatteryAndRam()

    window.addEventListener('online', updateNetwork)
    window.addEventListener('offline', updateNetwork)
    if (navigator.connection) {
      navigator.connection.addEventListener('change', updateNetwork)
    }

    const pollMs = PowerSaveManager.getPollingInterval('batteryPollMs') || 15000
    const timer = setInterval(() => {
      fetchBatteryAndRam()
      updateNetwork()
    }, pollMs)

    return () => {
      cancelled = true
      clearInterval(timer)
      window.removeEventListener('online', updateNetwork)
      window.removeEventListener('offline', updateNetwork)
      if (navigator.connection) {
        navigator.connection.removeEventListener('change', updateNetwork)
      }
    }
  }, [powerSaveMode, isAppActive])

  const batteryColor = isCharging ? '#22c55e' : battery === null ? '#64748b' : battery > 50 ? '#00dbe7' : battery > 20 ? '#facc15' : '#f43f5e'
  const ramPercent = ram.total > 0 ? Math.round((ram.used / ram.total) * 100) : 0

  return (
    <section className="iris-card border border-white/10 rounded-2xl p-3.5 flex justify-between items-center group relative w-full h-full hover:border-primary-fixed-dim/40 transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-4">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-label-caps text-primary-fixed-dim tracking-wider uppercase font-bold">
              Battery Line
            </span>
            {isCharging && (
              <span className="material-symbols-outlined text-green-400 text-[10px] leading-none">
                bolt
              </span>
            )}
          </div>
          <div className="w-24 bg-white/10 h-1.5 rounded-full overflow-hidden mt-0.5 border border-white/5">
            <div
              className="h-full w-full origin-left rounded-full transition-transform duration-500"
              style={{ transform: `scaleX(${(battery ?? 0) / 100})`, backgroundColor: batteryColor }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-label-caps text-primary-fixed-dim tracking-wider uppercase font-bold">
            Signal
          </span>
          <div className="flex gap-1 mt-0.5 h-3.5 items-end">
            {activeSignalBars === null ? (
              <span className="text-[10px] leading-none text-on-surface-variant/60">N/A</span>
            ) : [1, 2, 3, 4].map((barNum) => {
              const isActive = barNum <= activeSignalBars
              const barHeight = 3.5 + barNum * 2.5
              return (
                <div
                  key={barNum}
                  className={`w-1.5 rounded-t transition-colors duration-300 ${
                    isActive ? 'bg-primary-fixed-dim' : 'bg-white/15'
                  }`}
                  style={{ height: `${barHeight}px` }}
                />
              )
            })}
          </div>
        </div>
      </div>

      <div className="text-right">
        <p className="font-mono-data text-[11px] text-primary-fixed-dim font-bold leading-none">
          {battery ?? '--'}% • {netType}
        </p>
        <p className="font-mono-data text-[10px] text-on-surface-variant/70 mt-1 uppercase">
          {ramPercent > 0 ? `MEMORY ${ramPercent}%` : 'MEMORY N/A'}
        </p>
      </div>
    </section>
  )
})

export default SignalWidget
