import { useCallback, useEffect, useRef, useState } from 'react'
import {
  batchCheckPermissions,
  checkAndRequestPermission,
  getAssistantAndHomeRoleStatus,
  isStorageAccessGranted,
  openAppSettings,
  requestDefaultLauncher,
  requestStorageAccess
} from '../components/LauncherPlugin'
import { waitForReturn } from '../utils/waitForReturn'

const RUNTIME = { mic: 'RECORD_AUDIO', camera: 'CAMERA', notifications: 'POST_NOTIFICATIONS' }
const ASK_ORDER = ['location', 'mic', 'camera', 'notifications', 'storage', 'defaultLauncher']

async function readGranted() {
  const [checked, storage, roles] = await Promise.all([
    batchCheckPermissions([...Object.values(RUNTIME), 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION']),
    isStorageAccessGranted(),
    getAssistantAndHomeRoleStatus().catch(() => null)
  ])
  const has = (name) => checked.some(c => c.permission === name && c.granted)
  return {
    mic: has(RUNTIME.mic),
    camera: has(RUNTIME.camera),
    notifications: has(RUNTIME.notifications),
    location: has('ACCESS_FINE_LOCATION') || has('ACCESS_COARSE_LOCATION'),
    storage,
    defaultLauncher: Boolean(roles?.isDefaultHome)
  }
}

async function askLocation() {
  const { Geolocation } = await import('@capacitor/geolocation')
  const result = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] })
  const states = [result?.location, result?.coarseLocation]
  return { granted: states.includes('granted'), blocked: states.every(s => s === 'denied') }
}

export default function useSetupPermissions({ onLocationAllowed, sdkVersion }) {
  const [granted, setGranted] = useState({})
  const [blocked, setBlocked] = useState({})
  const [asking, setAsking] = useState(false)
  const askingRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const now = await readGranted()
      setGranted(now)
      return now
    } catch (e) {
      console.error('Could not read permissions', e)
      return {}
    }
  }, [])

  useEffect(() => {
    refresh()
    const onVisible = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const ask = useCallback(async (id) => {
    const storageDialog = id === 'storage' && sdkVersion > 0 && sdkVersion < 30
    if ((id === 'storage' && !storageDialog) || id === 'defaultLauncher') {
      const back = waitForReturn()
      await (id === 'storage' ? requestStorageAccess() : requestDefaultLauncher()).catch(() => {})
      await back
      return
    }
    const result = id === 'location' ? await askLocation() : await checkAndRequestPermission(storageDialog ? 'READ_EXTERNAL_STORAGE' : RUNTIME[id])
    setBlocked(prev => ({ ...prev, [id]: !result?.granted && Boolean(result?.blocked) }))
    if (id === 'location' && result?.granted) onLocationAllowed()
  }, [onLocationAllowed, sdkVersion])

  const run = useCallback(async (ids) => {
    if (askingRef.current) return
    askingRef.current = true
    setAsking(true)
    try {
      for (const id of ids) {
        await ask(id).catch(e => console.error(`Could not ask for ${id}`, e))
        await refresh()
      }
    } finally {
      askingRef.current = false
      setAsking(false)
    }
  }, [ask, refresh])

  const requestPermission = useCallback((id) => {
    if (blocked[id]) return openAppSettings('com.stitch.iris.launcher')
    return run([id])
  }, [blocked, run])

  const requestAll = useCallback((ids) => (
    run(ASK_ORDER.filter(id => ids.includes(id) && !granted[id] && !blocked[id]))
  ), [run, granted, blocked])

  return { granted, blocked, asking, requestPermission, requestAll }
}
