import { useEffect } from 'react'
import { isNative, setFullscreen, restartKeepAlive, setVaultPackages, addNotificationListener, addNotificationPostedListener, getArchivedNotifications, dismissNotification, addPackageChangeListener, addHomePressedListener, consumeCopilotSavedItems } from '../components/LauncherPlugin'
import PowerSaveManager from '../utils/PowerSaveManager'
import { useAppStore } from '../stores/appStore'
import { useAppsStore, prewarmAppIcons } from '../stores/appsStore'
import useBadgeStore from '../stores/badgeStore'
import { useNotificationStore } from '../stores/notificationStore'
import { closeOpenPicker } from '../utils/openPicker'
import { normalizeCopilotSavedTask } from '../utils/copilotTaskSync'
import { TASKS_CHANGED_EVENT, collectDueTasks, nextDueMs, snoozeTask } from '../utils/taskReminders'
import { secureDataReady } from '../utils/secureStorage'
import { canShowReminders, readDayTasks, syncTaskReminders } from '../utils/reminderScheduler'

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
          const { showChronoLock, showVaultExplorer, activePage: cur } = useAppStore.getState()
          const overlayOpen = showChronoLock || showVaultExplorer
          if (!overlayOpen && closeOpenPicker()) return
          setShowChronoLock(false); setShowVaultExplorer(false); setIsVaultUnlocked(false); setShowLiveConfigModal(false)
          if (cur === 'iris_tools' && overlayOpen) return
          if (cur === 'private') setActivePage('iris_tools')
          else if (cur !== 'home') setActivePage('home')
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
    let reloadTimer = null
    const pkgListener = addPackageChangeListener(() => {
      clearTimeout(reloadTimer)
      reloadTimer = setTimeout(loadNativeApps, 600)
    })
    return () => {
      clearTimeout(reloadTimer)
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
    let debounce = null
    const queueSync = () => {
      clearTimeout(debounce)
      debounce = setTimeout(syncTaskReminders, 400)
    }
    queueSync()
    secureDataReady.then(() => window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY')))
    window.addEventListener(TASKS_CHANGED_EVENT, queueSync)
    return () => {
      clearTimeout(debounce)
      window.removeEventListener(TASKS_CHANGED_EVENT, queueSync)
    }
  }, [])

  useEffect(() => {
    if (!isAppActive) return
    let timer = null
    let cancelled = false
    const run = async () => {
      clearTimeout(timer)
      await secureDataReady
      if (cancelled) return
      const { late } = collectDueTasks(readDayTasks())
      const alreadyNotified = late.length > 0 && await canShowReminders()
      if (cancelled) return
      const now = Date.now()
      const tasks = readDayTasks()
      const due = collectDueTasks(tasks, now)
      const handled = new Set([...due.fresh, ...due.late].map(t => t.id))
      const shown = alreadyNotified ? due.fresh : [...due.late, ...due.fresh]
      if (handled.size > 0) {
        localStorage.setItem('iris_day_tasks', JSON.stringify(tasks.map(t => t && handled.has(t.id) ? { ...t, alarmTriggered: true } : t)))
        window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY'))
        shown.forEach(task => window.dispatchEvent(new CustomEvent('TRIGGER_TASK_ALARM', { detail: task })))
      }
      clearTimeout(timer)
      const next = nextDueMs(tasks, now)
      if (next !== null) timer = setTimeout(run, Math.min(next - now + 50, 3600000))
    }
    const rerun = () => { clearTimeout(timer); timer = setTimeout(run, 250) }
    run()
    window.addEventListener(TASKS_CHANGED_EVENT, rerun)
    return () => {
      cancelled = true
      clearTimeout(timer)
      window.removeEventListener(TASKS_CHANGED_EVENT, rerun)
    }
  }, [isAppActive])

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
            if (action === 'MARK_DONE') return { ...task, done: true, completed: true, alarmTriggered: true }
            if (action === 'SNOOZE_15') return snoozeTask(task)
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
        await secureDataReady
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
