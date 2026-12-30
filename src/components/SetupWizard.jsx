import React, { useState, useEffect, useCallback, useRef } from 'react'
import { OEM_INSTRUCTIONS } from '../data/oemData'
import PermissionsStep from './PermissionsStep'
import SetupWelcomeStep from './setup/SetupWelcomeStep'
import SetupOemStep from './setup/SetupOemStep'
import SetupNodeStep from './setup/SetupNodeStep'
import SetupVaultStep from './setup/SetupVaultStep'
import SetupReadyStep from './setup/SetupReadyStep'
import { getDeviceOemInfo, requestIgnoreBatteryOptimizations, openOemBatterySettings } from './LauncherPlugin'
import useSetupPermissions from '../hooks/useSetupPermissions'
import { saveWeatherLocation } from '../utils/weather'

export default function SetupWizard({ onComplete }) {
  const [step, setStep] = useState(0)
  const [city, setCity] = useState('Tokyo')
  const [citySource, setCitySource] = useState(null)
  const citySourceRef = useRef(null)
  const [oemInfo, setOemInfo] = useState({ manufacturer: 'unknown', model: 'unknown', sdkVersion: 0 })
  const [oemBatteryDone, setOemBatteryDone] = useState(false)
  const [detectingLocation, setDetectingLocation] = useState(false)

  useEffect(() => {
    getDeviceOemInfo().then(setOemInfo).catch(e => console.error('Could not read device details', e))
  }, [])

  const manufacturer = (oemInfo.manufacturer || '').toLowerCase().trim()
  const oemData = OEM_INSTRUCTIONS[manufacturer]
  const needsOemStep = !!oemData

  const handleNext = useCallback(() => {
    setStep((s) => {
      const next = s + 1
      if (next === 2 && !needsOemStep) return 3
      return next
    })
  }, [needsOemStep])

  const updateCity = useCallback((name, source) => {
    citySourceRef.current = source
    setCity(name)
    setCitySource(source)
  }, [])

  const handleDetectLocation = useCallback(async ({ replaceTyped = true } = {}) => {
    setDetectingLocation(true)
    try {
      const { Geolocation } = await import('@capacitor/geolocation')
      const pos = await Geolocation.getCurrentPosition({ timeout: 8000, enableHighAccuracy: false })
      const lat = pos.coords.latitude
      const lon = pos.coords.longitude
      if (!replaceTyped && citySourceRef.current === 'city') return
      updateCity('My location', 'gps')
      localStorage.setItem('iris_weather_lat', lat)
      localStorage.setItem('iris_weather_lon', lon)

      const res = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`
      )
      const data = await res.json()
      const detected = data.city || data.locality || data.principalSubdivision
      if (detected && citySourceRef.current === 'gps') updateCity(detected, 'gps')
    } catch (e) {
      console.warn('Manual GPS detect error:', e)
    } finally {
      setDetectingLocation(false)
    }
  }, [updateCity])

  const handleLocationAllowed = useCallback(() => {
    handleDetectLocation({ replaceTyped: false })
  }, [handleDetectLocation])

  const permissions = useSetupPermissions({ onLocationAllowed: handleLocationAllowed, sdkVersion: oemInfo.sdkVersion })

  const handleBatteryOptimization = useCallback(async () => {
    try {
      await requestIgnoreBatteryOptimizations()
    } catch {}
  }, [])

  const handleOpenOemSettings = useCallback(async () => {
    try {
      await openOemBatterySettings(oemInfo.manufacturer)
      setOemBatteryDone(true)
    } catch {
      setOemBatteryDone(true)
    }
  }, [oemInfo.manufacturer])

  const finalizeSetup = useCallback(
    (options = {}) => {
      saveWeatherLocation(city, citySource)
      localStorage.setItem('iris_setup_complete', 'true')
      localStorage.setItem('iris_oem_battery_prompted', 'true')
      onComplete(options)
    },
    [city, citySource, onComplete]
  )

  const permissionRows = [
    { id: 'defaultLauncher', icon: 'home', label: 'Default home app', desc: 'Open IRIS when you press Home' },
    { id: 'location', icon: 'my_location', label: 'Location', desc: 'Weather for where you are' },
    { id: 'mic', icon: 'mic', label: 'Microphone', desc: 'Voice assistant and hands-free use' },
    { id: 'camera', icon: 'videocam', label: 'Camera', desc: 'Visual search and vault break-in photos' },
    { id: 'storage', icon: 'folder_open', label: 'Files', desc: 'Private files and your own wallpapers' },
  ]
  if (oemInfo.sdkVersion >= 33) {
    permissionRows.push({
      id: 'notifications',
      icon: 'notifications',
      label: 'Notifications',
      desc: 'Task reminders and app badges',
    })
  }

  const stepLabels = ['WELCOME', 'PERMISSIONS', 'BATTERY', 'WEATHER', 'VAULT', 'READY']

  return (
    <div className="fixed inset-0 z-[9999] bg-[#03060a] text-white flex flex-col justify-center items-center overflow-hidden font-mono-data select-none px-4">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(0,242,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(0,242,255,0.03)_1px,transparent_1px)] bg-[size:32px_32px] [transform:perspective(500px)_rotateX(60deg)_translateY(-100px)_translateZ(-200px)] opacity-60" />

      <div className="relative z-10 max-w-sm w-full p-5 glass-surface border border-primary-fixed-dim/30 rounded-2xl shadow-[0_0_60px_rgba(var(--primary-rgb),0.15)] backdrop-blur-xl">
        <div className="flex items-center justify-between pb-3 mb-2 border-b border-white/10 text-[10.5px] text-primary-fixed-dim font-bold tracking-widest">
          <span>STEP {!needsOemStep && step > 2 ? step : step + 1}</span>
          <div className="flex gap-1.5 items-center">
            {stepLabels.map((lbl, idx) => {
              if (idx === 2 && !needsOemStep) return null
              const isCurrent = step === idx
              const isPast = step > idx
              return (
                <div
                  key={lbl}
                  className={`h-1.5 rounded-full transition-all ${
                    isCurrent
                      ? 'w-4 bg-primary-fixed-dim shadow-[0_0_8px_rgba(var(--primary-rgb),0.6)]'
                      : isPast
                      ? 'w-1.5 bg-success'
                      : 'w-1.5 bg-white/20'
                  }`}
                  title={lbl}
                />
              )
            })}
          </div>
          <span>SETUP</span>
        </div>

        {step === 0 && <SetupWelcomeStep oemInfo={oemInfo} onNext={handleNext} />}

        {step === 1 && (
          <PermissionsStep
            permissionsGranted={permissions.granted}
            permissionsBlocked={permissions.blocked}
            asking={permissions.asking}
            permissionRows={permissionRows}
            requestPermission={permissions.requestPermission}
            onGrantAll={() => permissions.requestAll(permissionRows.map(row => row.id))}
            onNext={handleNext}
            onBatteryOptimization={handleBatteryOptimization}
          />
        )}

        {step === 2 && needsOemStep && (
          <SetupOemStep
            oemData={oemData}
            oemBatteryDone={oemBatteryDone}
            onOpenOemSettings={handleOpenOemSettings}
            onBatteryOptimization={handleBatteryOptimization}
            onNext={handleNext}
          />
        )}

        {step === 3 && (
          <SetupNodeStep
            city={city}
            citySource={citySource}
            onChangeCity={updateCity}
            onDetectLocation={() => handleDetectLocation()}
            detectingLocation={detectingLocation}
            onNext={handleNext}
          />
        )}

        {step === 4 && <SetupVaultStep onNext={handleNext} />}

        {step === 5 && <SetupReadyStep city={city} onComplete={finalizeSetup} />}
      </div>
    </div>
  )
}
