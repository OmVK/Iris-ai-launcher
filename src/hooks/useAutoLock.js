import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { addScreenOffListener, getLastScreenOff, isNative } from '../components/LauncherPlugin'
import { lockDelayMs, locksOnLeave, readLockSettings, shouldLockAfterAway } from '../utils/lockPolicy'

export default function useAutoLock({ isVaultUnlocked, isAppActive, setIsVaultUnlocked, setShowVaultExplorer }) {
  const leftAtRef = useRef(0)

  const lock = useCallback(() => {
    setIsVaultUnlocked(false)
    setShowVaultExplorer(false)
  }, [setIsVaultUnlocked, setShowVaultExplorer])

  useLayoutEffect(() => {
    if (!isVaultUnlocked) {
      leftAtRef.current = 0
      return
    }
    const settings = readLockSettings()

    if (!isAppActive) {
      leftAtRef.current = Date.now()
      if (locksOnLeave(settings)) lock()
    } else if (leftAtRef.current > 0) {
      const leftAt = leftAtRef.current
      leftAtRef.current = 0
      if (shouldLockAfterAway(settings, Date.now() - leftAt)) {
        lock()
        return
      }
      if (settings.label === 'Screen off') {
        getLastScreenOff().then(time => { if (time >= leftAt - 3000) lock() }).catch(lock)
      }
    }

    let timer = null
    const restart = () => {
      clearTimeout(timer)
      const delay = lockDelayMs(readLockSettings())
      if (delay !== null) timer = setTimeout(lock, delay)
    }
    restart()
    window.addEventListener('pointerdown', restart, { passive: true, capture: true })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', restart, { capture: true })
    }
  }, [isVaultUnlocked, isAppActive, lock])

  useEffect(() => {
    if (!isNative || !isVaultUnlocked) return
    const handle = addScreenOffListener(() => {
      if (readLockSettings().label === 'Screen off') lock()
    })
    return () => { handle?.then?.(h => h.remove()).catch(() => {}) }
  }, [isVaultUnlocked, lock])
}
