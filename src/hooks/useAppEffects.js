import { useEffect } from 'react'
import { isNative, setFullscreen, restartKeepAlive, setVaultPackages, addNotificationListener, addNotificationPostedListener, getArchivedNotifications, dismissNotification, addPackageChangeListener, addHomePressedListener, consumeCopilotSavedItems } from '../components/LauncherPlugin'
import PowerSaveManager from '../utils/PowerSaveManager'
import { useAppStore } from '../stores/appStore'
import { useAppsStore, prewarmAppIcons } from '../stores/appsStore'
import useBadgeStore from '../stores/badgeStore'
import { useNotificationStore } from '../stores/notificationStore'
import { closeOpenPicker } from '../utils/openPicker'
import { normalizeCopilotSavedTask } from '../utils/copilotTaskSync'

export default function useAppEffects({ isAppActive, setIsAppActive, setShowChronoLock, setShowVaultExplorer, setIsVaultUnlocked, setShowLiveConfigModal, setActivePage, loadNativeApps, lockedApps, fullscreenActive, isVaultUnlocked, powerSaveMode }) {
  useEffect(() => { setVaultPackages(lockedApps) }, [lockedApps])

  useEffect(() => {
    PowerSaveManager.startFrameGovernor()
  }, [])

  useEffect(() => {
    setFullscreen(fullscreenActive)

    if (isNative) {
      import('@capacitor/status-bar').then(({ StatusBar, Style }) => {
        StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {})
        StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
        StatusBar.setBackgroundColor({ color: '#00000000' }).catch(() => {})
      }).catch(() => {})
      let backHandle, stateHandle
      let isMounted = true
      import('@capacitor/app').then(({ App: CapacitorApp }) => {
        if (!isMounted) return
        backHandle = CapacitorApp.addListener('backButton', () => {
          if (closeOpenPicker()) return
          setShowChronoLock(false); setShowVaultExplorer(false); setIsVaultUnlocked(false); setShowLiveConfigModal(false)
          const cur = useAppStore.getState().activePage
          if (cur !== 'home') setActivePage('home')
        })
        stateHandle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          setIsAppActive(isActive)
          if (isActive) {
            restartKeepAlive()
            const currentApps = useAppsStore.getState().installedApps
            if (!currentApps || currentApps.length === 0) {
              loadNativeApps()
            } else {
              prewarmAppIcons(currentApps)
            }
          }
        })
      })
      const homeHandle = addHomePressedListener(() => {
        closeOpenPicker()
        setShowChronoLock(false)
        setShowVaultExplorer(false)
        setShowLiveConfigModal(false)
        useAppStore.getState().setShowArcSearch(false)
        useAppStore.getState().setShowVpnBrowser(false)
        const cur = useAppStore.getState().activePage
        if (cur !== 'home') setActivePage('home')
      })
      return () => {
        isMounted = false
        backHandle?.then(h => h.remove()); stateHandle?.then(h => h.remove())
        if (homeHandle && typeof homeHandle.remove === 'function') homeHandle.remove()
        else if (homeHandle && typeof homeHandle.then === 'function') homeHandle.then(h => h?.remove?.())
      }
    }
  }, [fullscreenActive, loadNativeApps, setActivePage, setIsAppActive, setIsVaultUnlocked, setShowChronoLock, setShowLiveConfigModal, setShowVaultExplorer])

  // Package installation/uninstallation live sync
  useEffect(() => {
    if (!isNative) return
    const pkgListener = addPackageChangeListener(() => {
      loadNativeApps()
    })
    return () => {
      if (pkgListener && typeof pkgListener.remove === 'function') pkgListener.remove()
      else if (pkgListener && typeof pkgListener.then === 'function') pkgListener.then(h => h?.remove?.()).catch(() => {})
    }
  }, [loadNativeApps])

  useEffect(() => {
    if (!isNative || !isAppActive) return
    const interval = PowerSaveManager.getPollingInterval('keepAlivePollMs')
    const watchdog = setInterval(() => {
      if (!document.hidden) restartKeepAlive()
    }, interval)
    const onVis = () => { if (!document.hidden) restartKeepAlive() }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(watchdog); document.removeEventListener('visibilitychange', onVis) }
  }, [isAppActive, powerSaveMode])

  useEffect(() => {
    if (!isAppActive) return
    let lastCheckedMinute = -1
    const checkTasks = () => {
      const now = new Date()
      if (now.getMinutes() === lastCheckedMinute) return
      try {
        const cached = localStorage.getItem('iris_day_tasks')
        if (!cached) return
        let tasks = JSON.parse(cached)
        let changed = false
        tasks.forEach(task => {
          if (!task.done && task.time !== "ALL_DAY // DIRECTIVE" && !task.alarmTriggered) {
            const rawIso = task.rawTime || (typeof task.time === 'string' ? task.time.replace(' @ ', 'T') : '')
            const taskTime = rawIso ? new Date(rawIso).getTime() : NaN
            if (!isNaN(taskTime) && Date.now() >= taskTime && Date.now() < taskTime + 120000) {
              task.alarmTriggered = true; changed = true
              window.dispatchEvent(new CustomEvent('TRIGGER_TASK_ALARM', { detail: task }))
            }
          }
        })
        if (changed) {
          localStorage.setItem('iris_day_tasks', JSON.stringify(tasks))
          window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY'))
        }
      } catch (e) { console.warn('[IRIS] Task check failed:', e) }
      lastCheckedMinute = now.getMinutes()
    }
    const interval = setInterval(() => { if (!document.hidden) checkTasks() }, PowerSaveManager.getPollingInterval('taskCheckPollMs'))
    return () => clearInterval(interval)
  }, [isAppActive, powerSaveMode])

  useEffect(() => {
    if (!isVaultUnlocked) return

    const mapAppLockTimeout = (label) => {
      if (label === '30 seconds') return 30000
      if (label === '1 minute') return 60000
      if (label === '5 minutes') return 300000
      return 0
    }

    const vaultMs = parseInt(localStorage.getItem('vault_auto_lock') || '0', 10)
    const appLockLabel = localStorage.getItem('iris_app_lock_timeout') || 'Immediate'
    const appLockMs = mapAppLockTimeout(appLockLabel)

    if (!isAppActive && (appLockLabel === 'Immediate' || appLockLabel === 'Screen off')) {
      setIsVaultUnlocked(false)
      setShowVaultExplorer(false)
      return
    }

    const activeTimeoutMs = vaultMs > 0 ? vaultMs : appLockMs
    if (!activeTimeoutMs) return
    const timer = setTimeout(() => {
      setIsVaultUnlocked(false)
      setShowVaultExplorer(false)
    }, activeTimeoutMs)
    return () => clearTimeout(timer)
  }, [isVaultUnlocked, isAppActive, setIsVaultUnlocked, setShowVaultExplorer])

  useEffect(() => {
    const handle = (e) => {
      const { id, action } = e.detail
      try {
        const cached = localStorage.getItem('iris_day_tasks')
        if (!cached) return
        let tasks = JSON.parse(cached)
        tasks = tasks.map(task => {
          if (task.id === id) {
            if (action === 'MARK_DONE') return { ...task, done: true, alarmTriggered: true }
            if (action === 'SNOOZE_15') {
              const rawIso = task.rawTime || (typeof task.time === 'string' ? task.time.replace(' @ ', 'T') : '')
              const parsedMs = rawIso ? new Date(rawIso).getTime() : NaN
              const ct = Number.isNaN(parsedMs) ? Date.now() : parsedMs
              const nt = new Date(ct + 15 * 60000)
              const localIso = new Date(nt.getTime() - (nt.getTimezoneOffset() * 60000)).toISOString().slice(0, 16)
              return { ...task, done: false, alarmTriggered: false, time: localIso }
            }
          }
          return task
        })
        localStorage.setItem('iris_day_tasks', JSON.stringify(tasks))
        window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY'))
      } catch (e) { console.warn('[IRIS] Task state update failed:', e) }
    }
    window.addEventListener('UPDATE_TASK_STATE', handle)
    return () => window.removeEventListener('UPDATE_TASK_STATE', handle)
  }, [])

  useEffect(() => {
    const syncFromNative = async () => {
      try {
        const archived = await getArchivedNotifications()
        if (Array.isArray(archived) && archived.length > 0) {
          const installed = useAppsStore?.getState?.()?.installedApps || []
          useNotificationStore.getState().syncNativeArchive(archived, installed)
        }
        const saved = await consumeCopilotSavedItems()
        if (Array.isArray(saved?.tasks) && saved.tasks.length > 0) {
          const existingTasks = JSON.parse(localStorage.getItem('iris_day_tasks') || '[]')
          const now = Date.now()
          const newTasks = saved.tasks
            .map((entry, idx) => normalizeCopilotSavedTask(entry, now, idx))
            .filter(t => t.text.length > 0)
          const mergedTasks = [...newTasks, ...existingTasks].slice(0, 100)
          localStorage.setItem('iris_day_tasks', JSON.stringify(mergedTasks))
          window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY'))
        }
        if (Array.isArray(saved?.notes) && saved.notes.length > 0) {
          const existingNotes = JSON.parse(localStorage.getItem('iris_voice_notes') || '[]')
          const nowStr = new Date().toLocaleString()
          const newNotes = saved.notes.map((txt) => ({
            text: String(txt).slice(0, 1000),
            time: nowStr,
          }))
          const mergedNotes = [...newNotes, ...existingNotes].slice(0, 100)
          localStorage.setItem('iris_voice_notes', JSON.stringify(mergedNotes))
        }
      } catch {}
    }

    syncFromNative()

    const onVis = () => {
      if (!document.hidden) syncFromNative()
    }
    document.addEventListener('visibilitychange', onVis)

    const postedListener = addNotificationPostedListener((posted) => {
      try {
        if (!posted) return
        const locked = useAppStore.getState().lockedApps || []
        const installed = useAppsStore?.getState?.()?.installedApps || []
        const pkg = posted.packageId || posted.packageName
        if (pkg && Array.isArray(locked) && locked.includes(pkg)) {
          dismissNotification(posted.key || posted.id)
          return
        }
        const matchedApp = installed.find(a => a.packageId === pkg || a.id === pkg)
        const appName = matchedApp?.label || matchedApp?.name || posted.appName || ''
        useNotificationStore.getState().recordNotification({ ...posted, appName }, { popBanner: true })
      } catch (e) {
        console.error('Failed to process posted notification:', e)
      }
    })

    const listener = addNotificationListener((data) => {
      try {
        if (!data) return
        if (data.badgeCounts || data.totalUnread !== undefined) {
          useBadgeStore.getState().setBadgeData(data)
        }
      } catch (e) {
        console.error("Failed to process notification update:", e)
      }
    })
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      if (postedListener && typeof postedListener.remove === 'function') postedListener.remove()
      else if (postedListener && typeof postedListener.then === 'function') postedListener.then(h => h?.remove?.()).catch(() => {})
      if (listener && typeof listener.remove === 'function') listener.remove()
      else if (listener && typeof listener.then === 'function') listener.then(h => h?.remove?.()).catch(() => {})
    }
  }, [])
}
