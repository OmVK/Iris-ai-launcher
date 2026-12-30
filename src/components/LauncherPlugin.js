import { registerPlugin, Capacitor } from '@capacitor/core'

// Register the custom native LauncherPlugin
export const NativeLauncher = registerPlugin('LauncherPlugin')

export const isNative = Capacitor.isNativePlatform()

export function logNotification(tag, text, type = 'info') {
  try {
    const cached = localStorage.getItem('iris_system_notifications')
    const logs = cached ? JSON.parse(cached) : []
    const newLog = {
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      tag: tag.toUpperCase(),
      text,
      type
    }
    const updated = [newLog, ...logs].slice(0, 20)
    localStorage.setItem('iris_system_notifications', JSON.stringify(updated))
    window.dispatchEvent(new CustomEvent('iris-notification-added', { detail: newLog }))
  } catch (e) {
    console.error("Failed to log notification:", e)
  }
}

// Use shared BUILTIN_APPS from constants.js

function downsampleIcon(iconDataUri) {
  return new Promise((resolve) => {
    try {
      if (!iconDataUri || !iconDataUri.startsWith('data:image/')) {
        resolve(iconDataUri)
        return
      }
      const img = new Image()
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = 128
          canvas.height = 128
          const ctx = canvas.getContext('2d')
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(img, 0, 0, 128, 128)
          resolve(canvas.toDataURL('image/png'))
        } catch {
          resolve(iconDataUri)
        }
      }
      img.onerror = () => resolve(iconDataUri)
      img.src = iconDataUri
    } catch {
      resolve(iconDataUri)
    }
  })
}

export async function getInstalledApps() {
  if (isNative) {
    try {
      const result = await NativeLauncher.getInstalledApps()
      if (result && result.apps) {
        const selfPkg = 'com.stitch.iris.launcher'
        const nativeMapped = await Promise.all(result.apps
          .filter(app => (app.rawPackageId || app.packageId) !== selfPkg)
          .map(async (app) => ({
            id: app.packageId,
            packageId: app.packageId,
            rawPackageId: app.rawPackageId || app.packageId,
            userSerial: app.userSerial ?? 0,
            isClone: Boolean(app.isClone),
            label: app.label,
            icon: await downsampleIcon(app.icon || 'rocket_launch'),
            cat: app.category || 'COMMUNICATION',
            isHome: false,
            version: app.version || '',
            permissions: app.permissions || 'STORAGE',
            storageSize: app.size || ''
          })))

        return nativeMapped
      }
      return []
    } catch (e) {
      console.error("Native Launcher getInstalledApps failed.", e)
      return []
    }
  } else {
    return []
  }
}

export async function launchApp(packageId, label = null, rect = null) {
  const displayLabel = label || packageId

  if (isNative) {
    try {
      let launchRect = rect
      if (!launchRect && typeof window !== 'undefined' && window.event) {
        const targetEl = window.event.currentTarget?.getBoundingClientRect
          ? window.event.currentTarget
          : window.event.target?.closest?.('.app-icon-item, button')
        if (targetEl?.getBoundingClientRect) {
          launchRect = targetEl.getBoundingClientRect()
        }
      }
      const payload = { packageId }
      if (launchRect && launchRect.width > 0 && launchRect.height > 0) {
        payload.x = Math.round(launchRect.left ?? launchRect.x ?? 0)
        payload.y = Math.round(launchRect.top ?? launchRect.y ?? 0)
        payload.width = Math.round(launchRect.width)
        payload.height = Math.round(launchRect.height)
      }
      await NativeLauncher.launchApp(payload)
      logNotification('APP_LAUNCH', `Successfully booted: ${displayLabel}`, 'success')
      return true
    } catch (e) {
      console.error(`Native Launcher: Failed to boot app intent for ${packageId}`, e)
      logNotification('APP_LAUNCH', `Failed to boot intent: ${packageId}`, 'warning')
      return false
    }
  } else {
    logNotification('APP_LAUNCH', `Successfully booted: ${displayLabel}`, 'success')
    return true
  }
}

export async function uninstallApp(packageId, label = null) {
  const displayLabel = label || packageId
  logNotification('APP_UNINSTALL', `Initiated uninstallation for: ${displayLabel}`, 'warning')

  if (isNative) {
    try {
      await NativeLauncher.uninstallApp({ packageId })
      return true
    } catch (e) {
      console.error(`Native Launcher: Failed to request package uninstallation for ${packageId}`, e)
      return false
    }
  } else {
    return true
  }
}

export async function openAppSettings(packageId) {
  if (isNative) {
    try {
      await NativeLauncher.openAppSettings({ packageId })
      return true
    } catch (e) {
      console.error(`Native Launcher: Failed to open app settings for ${packageId}`, e)
      return false
    }
  } else {
    return false
  }
}

export async function requestDefaultLauncher() {
  if (isNative) {
    try {
      const result = await NativeLauncher.requestDefaultLauncher()
      return result || {}
    } catch (e) {
      console.error("Native Launcher: Failed requesting default home role settings.", e)
      return {}
    }
  } else {
    return { alreadyDefault: false }
  }
}

export async function setFullscreen(enable) {
  if (isNative) {
    try {
      await NativeLauncher.setFullscreen({ enable })
      return true
    } catch (e) {
      console.error("Native Launcher: setFullscreen failed.", e)
      return false
    }
  } else {
    return true
  }
}

let mockFlashlight = false
export async function toggleFlashlight() {
  if (isNative) {
    try {
      const result = await NativeLauncher.toggleFlashlight()
      logNotification('HARDWARE', `Flashlight transceiver updated: ${result.status ? 'ENGAGED' : 'TERMINATED'}`, result.status ? 'success' : 'info')
      return result || {}
    } catch (e) {
      console.error("Native Launcher: toggleFlashlight failed.", e)
      logNotification('HARDWARE', 'Flashlight hardware interface failed.', 'warning')
      return { status: false }
    }
  } else {
    mockFlashlight = !mockFlashlight
    logNotification('HARDWARE', `Flashlight simulated: ${mockFlashlight ? 'ENGAGED' : 'DEACTIVATED'}`, mockFlashlight ? 'success' : 'info')
    return { status: mockFlashlight }
  }
}

export async function makeCall(number, speaker = false) {
  logNotification('TELEPHONY', `Opening the dialer for ${number}`, 'info')
  if (isNative) {
    try {
      await NativeLauncher.makeCall({ number, speaker })
      return true
    } catch (e) {
      console.error(`Native Launcher: makeCall failed for number: ${number}`, e)
      logNotification('TELEPHONY', `Failed to route phone call to: ${number}`, 'warning')
      return false
    }
  } else {
    window.open(`tel:${number}`, '_blank')
    return true
  }
}

export async function setAlarm(hour, minutes, message = "IRIS AI Assistant") {
  logNotification('SYS_ALARM', `Scheduled alarm for ${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')} - "${message}"`, 'success')
  if (isNative) {
    try {
      await NativeLauncher.setAlarm({ hour, minutes, message })
      return true
    } catch (e) {
      console.error(`Native Launcher: setAlarm failed for time: ${hour}:${minutes}`, e)
      logNotification('SYS_ALARM', `Failed scheduling alarm for ${hour}:${minutes}`, 'warning')
      return false
    }
  } else {
    return true
  }
}

export async function speakTextNative(text) {
  if (isNative) {
    try {
      await NativeLauncher.speakText({ text })
      return true
    } catch (e) {
      console.error("Native TTS speak failed:", e)
      return false
    }
  }
  return new Promise((resolve) => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.onend = () => resolve(true)
        utterance.onerror = () => resolve(false)
        window.speechSynthesis.speak(utterance)
        setTimeout(() => resolve(true), Math.max(1200, text.length * 70))
      } else {
        setTimeout(() => resolve(true), 1000)
      }
    } catch (e) {
      console.warn('[IRIS] speakTextNative fallback warning:', e)
      resolve(false)
    }
  })
}


export async function speakCartesiaNative(text, voiceId, apiKey) {
  if (isNative) {
    try {
      return await NativeLauncher.speakCartesiaNative({ text, voiceId, apiKey })
    } catch (e) {
      console.error('Cartesia TTS failed:', e)
      throw e
    }
  }
}


export async function stopAudio() {
  if (isNative) {
    try {
      return await NativeLauncher.stopAudio()
    } catch (e) {
      console.error('Stop audio failed:', e)
    }
  }
}

export async function dispatchMediaKey(key = 'play_pause') {
  if (isNative) {
    try {
      await NativeLauncher.dispatchMediaKey({ key })
      return true
    } catch (e) {
      console.error('Failed to dispatch media key:', e)
      return false
    }
  }
  return false
}

export async function getActiveMediaSession() {
  if (isNative) {
    try {
      if (NativeLauncher.getActiveMediaSession) {
        return (await NativeLauncher.getActiveMediaSession()) || { isMusicActive: false, isPlaying: false }
      }
    } catch (e) {
      console.error('Failed to get active media session:', e)
    }
  }
  return { isMusicActive: false, isPlaying: false }
}

export function addAudioFinishedListener(callback) {
  if (isNative) {
    return NativeLauncher.addListener('onAudioFinished', callback)
  }
  return { remove: () => { } }
}

export async function stopSpeakingNative() {
  if (isNative) {
    try {
      await NativeLauncher.stopSpeakingNative()
      return true
    } catch (e) {
      console.error("Native TTS stop failed", e)
      return false
    }
  } else {
    return true
  }
}

export async function setVoiceSettingsNative(pitch, rate, voiceTimbre = 'natural_female') {
  if (isNative) {
    try {
      await NativeLauncher.setVoiceSettings({ pitch, rate, voiceTimbre })
      return true
    } catch (e) {
      console.error("Native TTS setVoiceSettings failed", e)
      return false
    }
  } else {
    return true
  }
}


export async function getAppShortcuts(packageId) {
  if (!isNative) return []
  try {
    const res = await NativeLauncher.getAppShortcuts({ packageId })
    return res?.shortcuts || []
  } catch {
    return []
  }
}

export async function launchAppShortcut(packageId, shortcutId) {
  if (!isNative) return false
  try {
    await NativeLauncher.launchAppShortcut({ packageId, shortcutId })
    return true
  } catch {
    return false
  }
}

export async function getActiveNotifications() {
  if (isNative) {
    try {
      const res = await NativeLauncher.getActiveNotifications()
      if (res && res.notifications && typeof res.notifications === 'string') {
        return JSON.parse(res.notifications)
      }
      return []
    } catch (e) {
      console.error("Failed to get active notifications", e)
      return []
    }
  } else {
    return []
  }
}

export async function dismissNotification(key) {
  if (isNative) {
    try {
      await NativeLauncher.dismissNotification({ key })
      return true
    } catch (e) {
      console.error("Failed to dismiss notification", e)
      return false
    }
  }
  return true
}

export async function setVaultPackages(packages) {
  if (isNative) {
    try {
      await NativeLauncher.setVaultPackages({ packages })
    } catch (e) {
      console.error("Failed to set vault packages", e)
    }
  }
}

export async function authorizeVaultSession() {
  if (isNative) {
    try {
      return await NativeLauncher.authorizeVaultSession()
    } catch (e) {
      console.error("Failed to authorize vault session", e)
      return { authorized: false }
    }
  }
  return { authorized: true }
}

export async function revokeVaultSession() {
  if (isNative) {
    try {
      return await NativeLauncher.revokeVaultSession()
    } catch (e) {
      console.error("Failed to revoke vault session", e)
    }
  }
  return { revoked: true }
}

export async function isVaultSessionActive() {
  if (isNative) {
    try {
      const res = await NativeLauncher.isVaultSessionActive()
      return res?.active === true
    } catch (e) {
      return false
    }
  }
  return true
}

export async function getVaultLockoutMs() {
  if (!isNative) return 0
  const result = await NativeLauncher.getVaultLockout()
  return result?.remainingLockoutMs || 0
}

export async function recordFailedVaultAttempt() {
  if (!isNative) return { lockedOut: false, failedAttempts: 0, remainingLockoutMs: 0 }
  try {
    return await NativeLauncher.recordFailedVaultAttempt()
  } catch (e) {
    return { lockedOut: false, failedAttempts: 0, remainingLockoutMs: 0 }
  }
}

export function addNotificationListener(callback) {
  if (isNative) {
    return NativeLauncher.addListener('onNotificationUpdated', callback)
  }
  return { remove: () => { } }
}

export function addNotificationPostedListener(callback) {
  if (isNative) {
    return NativeLauncher.addListener('onNotificationPosted', callback)
  }
  return { remove: () => { } }
}

export async function getArchivedNotifications() {
  if (!isNative) return []
  try {
    const res = await NativeLauncher.getArchivedNotifications()
    if (Array.isArray(res?.notifications)) return res.notifications
    if (typeof res?.notifications === 'string') return JSON.parse(res.notifications)
    return []
  } catch {
    return []
  }
}

export async function clearArchivedNotifications() {
  if (!isNative) return
  try {
    await NativeLauncher.clearArchivedNotifications()
  } catch { }
}

export async function deleteArchivedNotification(id) {
  if (!isNative || !id) return
  try {
    await NativeLauncher.deleteArchivedNotification({ id: String(id) })
  } catch { }
}

export async function expandNotificationPanel() {
  if (isNative) {
    try {
      await NativeLauncher.expandNotificationPanel()
      return true
    } catch (e) {
      console.error("Failed to expand notification panel", e)
      return false
    }
  } else {
    return true
  }
}

export async function authenticateBiometric() {
  if (isNative) {
    try {
      if (NativeLauncher.authenticateBiometric) {
        const result = await NativeLauncher.authenticateBiometric()
        if (!result.success && result.error) {
          logNotification('BIOMETRIC_ERR', `Vault Biometric error: ${result.error}`, 'error')
        }
        return result
      } else {
        console.warn("authenticateBiometric not implemented in native bridge.")
        return { success: false, error: 'Not implemented' }
      }
    } catch (e) {
      console.error("Biometric prompt failed:", e)
      logNotification('BIOMETRIC_CRASH', e.message, 'error')
      return { success: false, error: e.message }
    }
  } else {
    // Web Simulation: Immediately return true for testing, or allow user to bypass
    const res = window.confirm("[Web Simulation] Iris Vault Biometric Authentication. Click OK to simulate fingerprint success, or Cancel to use PIN.")
    return { success: res }
  }
}

export async function requestStorageAccess() {
  if (isNative) {
    try {
      if (NativeLauncher.requestStorageAccess) {
        await NativeLauncher.requestStorageAccess()
        return true
      }
    } catch (e) {
      console.error("Native requestStorageAccess failed", e)
      return false
    }
  }
  return false
}

export async function isStorageAccessGranted() {
  if (!isNative) return true
  try {
    if (NativeLauncher.isStorageAccessGranted) {
      const res = await NativeLauncher.isStorageAccessGranted()
      return !!res?.granted
    }
    return false
  } catch {
    return false
  }
}

export async function getSystemStats() {
  if (isNative) {
    try {
      if (NativeLauncher.getSystemStats) {
        const stats = await NativeLauncher.getSystemStats()
        return stats
      }
    } catch (e) {
      console.error("Native getSystemStats failed", e)
    }
  }
  return { memTotal: 0, memUsed: 0, memAvailable: 0, cpuTemp: null }
}

export async function getSignalLevel() {
  if (!isNative) return null
  try {
    return await NativeLauncher.getSignalLevel()
  } catch {
    return null
  }
}

export async function getDeviceOemInfo() {
  if (isNative) {
    try {
      const result = await NativeLauncher.getDeviceOemInfo()
      return result || { manufacturer: 'unknown', model: 'unknown', sdkVersion: 0 }
    } catch (e) {
      console.error("Failed to get device OEM info", e)
      return { manufacturer: 'unknown', model: 'unknown', sdkVersion: 0 }
    }
  }
  return { manufacturer: 'google', model: 'Web Browser', sdkVersion: 34 }
}

export async function requestIgnoreBatteryOptimizations() {
  if (isNative) {
    try {
      const result = await NativeLauncher.requestIgnoreBatteryOptimizations()
      return result || { prompted: false }
    } catch (e) {
      console.error("Failed to request battery optimization exemption", e)
      return { prompted: false }
    }
  }
  return { prompted: false, alreadyIgnoring: true }
}

export async function openOemBatterySettings(manufacturer) {
  if (isNative) {
    try {
      await NativeLauncher.openOemBatterySettings({ manufacturer })
      return true
    } catch (e) {
      console.error("Failed to open OEM battery settings", e)
      return false
    }
  }
  return true
}

export async function checkAndRequestPermission(permission) {
  if (isNative) {
    try {
      const result = await NativeLauncher.checkAndRequestPermission({ permission })
      return result || { granted: false, sdkRequired: false, message: 'Unknown' }
    } catch (e) {
      console.error(`Failed to check/request permission: ${permission}`, e)
      return { granted: false, sdkRequired: true, message: e.message }
    }
  }
  return { granted: true, sdkRequired: false, message: `${permission} auto-granted (web simulation)` }
}

export async function batchCheckPermissions(permissions) {
  if (isNative) {
    try {
      const result = await NativeLauncher.batchCheckPermissions({ permissions })
      return result?.results || []
    } catch (e) {
      console.error('Batch permission check failed:', e)
      return permissions.map(p => ({ permission: p, granted: false }))
    }
  }
  return permissions.map(p => ({ permission: p, granted: true }))
}

export async function batchRequestPermissions(permissions) {
  if (isNative) {
    try {
      const result = await NativeLauncher.batchRequestPermissions({ permissions })
      return result || { results: [], requested: 0 }
    } catch (e) {
      console.error('Batch permission request failed:', e)
      return { results: [], requested: 0 }
    }
  }
  return { results: permissions.map(p => ({ permission: p, granted: true })), requested: 0 }
}

export async function openPermissionSettings(permission) {
  if (isNative) {
    try {
      await NativeLauncher.openPermissionSettings({ permission })
    } catch (e) {
      console.error('Failed to open permission settings:', e)
    }
  }
}

export async function getPermissionStatusSummary() {
  if (isNative) {
    try {
      return await NativeLauncher.getPermissionStatusSummary()
    } catch (e) {
      console.error('Failed to get permission summary:', e)
      return { permissions: {}, granted: 0, total: 0 }
    }
  }
  return { permissions: {}, granted: 0, total: 0 }
}

export async function isAccessibilityServiceEnabled() {
  if (isNative) {
    try {
      const result = await NativeLauncher.isAccessibilityServiceEnabled()
      return result?.enabled || false
    } catch (e) {
      return false
    }
  }
  return false
}

export async function isUsageStatsEnabled() {
  if (isNative) {
    try {
      const result = await NativeLauncher.isUsageStatsEnabled()
      return result?.enabled || false
    } catch (e) {
      return false
    }
  }
  return false
}

export async function isOverlayPermissionGranted() {
  if (isNative) {
    try {
      const result = await NativeLauncher.isOverlayPermissionGranted()
      return Boolean(result?.granted ?? result?.enabled)
    } catch {
      return false
    }
  }
  return false
}

export async function performGlobalAction(action) {
  if (isNative) {
    try {
      const result = await NativeLauncher.performGlobalAction({ action })
      return result?.performed || false
    } catch (e) {
      console.error('Failed to perform global action:', e)
      return false
    }
  }
  return false
}


export function addPackageChangeListener(callback) {
  if (isNative) {
    return NativeLauncher.addListener('onPackageChanged', callback)
  }
  return { remove: () => { } }
}

export async function restartKeepAlive() {
  if (isNative) {
    try {
      await NativeLauncher.restartKeepAlive()
    } catch (e) {
      console.error('Failed to restart keep-alive service:', e)
    }
  }
}

export async function execCommand(command) {
  if (isNative) {
    try {
      const result = await NativeLauncher.execCommand({ command })
      return result || { output: '', error: '', exitCode: 0 }
    } catch (e) {
      return { output: '', error: e.message, exitCode: 1 }
    }
  }
  return { output: '[Web] Shell commands not available in browser', error: '', exitCode: 1 }
}

export async function getSystemInfo() {
  if (isNative) {
    try {
      return await NativeLauncher.getSystemInfo()
    } catch (e) {
      console.error('Failed to get system info:', e)
      return null
    }
  }
  return null
}

export async function getSystemWallpaper() {
  if (isNative) {
    try {
      return await NativeLauncher.getSystemWallpaper()
    } catch (e) {
      console.error('Failed to get system wallpaper:', e)
      return null
    }
  }
  return null
}



export async function lookupContact(name) {
  if (isNative) {
    try {
      if (NativeLauncher.lookupContact) {
        return await NativeLauncher.lookupContact({ name })
      }
    } catch (e) {
      console.error('Failed to lookup contact:', e)
    }
  }
  return { found: false }
}

export async function lookupContactMultiple(name) {
  if (isNative) {
    try {
      if (NativeLauncher.lookupContactMultiple) {
        const result = await NativeLauncher.lookupContactMultiple({ name })
        if (result && result.contacts) {
          return JSON.parse(result.contacts)
        }
      }
    } catch (e) {
      console.error('Failed to lookup multiple contacts:', e)
    }
  }
  return []
}

export async function sendSMS(number, message = '') {
  if (isNative) {
    try {
      if (NativeLauncher.sendSMS) {
        await NativeLauncher.sendSMS({ number, message })
        return true
      }
    } catch (e) {
      console.error('Failed to send SMS:', e)
    }
  } else {
    window.open(`sms:${number}?body=${encodeURIComponent(message)}`, '_blank')
    return true
  }
  return false
}

export async function getInstalledIconPacks() {
  if (!isNative) return []
  try {
    const res = await NativeLauncher.getInstalledIconPacks()
    return res?.iconPacks || []
  } catch {
    return []
  }
}

export async function loadIconPackFilter(packageName) {
  if (!isNative) return {}
  try {
    const res = await NativeLauncher.loadIconPackFilter({ packageName })
    return res?.iconMap || {}
  } catch {
    return {}
  }
}

// ─── Native Security & Cybersecurity Tools ───────────────
export async function listProcesses(sort = 'cpu') {
  if (!isNative) return { processes: [], count: 0 }
  try {
    return await NativeLauncher.listProcesses({ sort })
  } catch (e) {
    console.error('Failed to list processes:', e)
    return { processes: [], count: 0, error: e.message }
  }
}

export async function portScan(host, startPort = 1, endPort = 1024, timeout = 1500) {
  if (!isNative) return { host, openPorts: [], totalScanned: 0 }
  try {
    return await NativeLauncher.portScan({ host, startPort, endPort, timeout })
  } catch (e) {
    console.error('Failed to run port scan:', e)
    return { host, openPorts: [], error: e.message }
  }
}

export async function dnsLookup(host) {
  if (!isNative) return { host, records: [] }
  try {
    return await NativeLauncher.dnsLookup({ host })
  } catch (e) {
    console.error('Failed to perform DNS lookup:', e)
    return { host, records: [], error: e.message }
  }
}

export async function whoisLookup(domain) {
  if (!isNative) return { domain, raw: '' }
  try {
    return await NativeLauncher.whoisLookup({ domain })
  } catch (e) {
    console.error('Failed to run WHOIS lookup:', e)
    return { domain, raw: '', error: e.message }
  }
}

export async function traceroute(host, maxHops = 15, timeout = 3000) {
  if (!isNative) return { host, hops: [] }
  try {
    return await NativeLauncher.traceroute({ host, maxHops, timeout })
  } catch (e) {
    console.error('Failed to execute traceroute:', e)
    return { host, hops: [], error: e.message }
  }
}

export async function sqlmapCheck(url) {
  if (!isNative) return { url, vulnerable: false, vulnerabilities: [] }
  try {
    return await NativeLauncher.sqlmapCheck({ url })
  } catch (e) {
    console.error('Failed to run SQL vulnerability check:', e)
    return { url, vulnerable: false, error: e.message }
  }
}

// ─── Audio & Model Downloading ───────────────────────────
export async function playAudioBase64(data) {
  if (!isNative) return false
  try {
    await NativeLauncher.playAudioBase64({ data })
    return true
  } catch (e) {
    console.error('Failed to play base64 audio:', e)
    return false
  }
}

export async function playAudioFile(path) {
  if (!isNative) return false
  try {
    await NativeLauncher.playAudioFile({ path })
    return true
  } catch (e) {
    console.error('Failed to play audio file:', e)
    return false
  }
}

export async function getInstalledApkSha256() {
  if (!isNative) return ''
  try {
    const res = await NativeLauncher.getInstalledApkSha256()
    return res?.sha256 || ''
  } catch {
    return ''
  }
}

export async function downloadAndInstallUpdate(url) {
  if (!isNative || !url) return { started: false, permissionRequired: false }
  try {
    return await NativeLauncher.downloadAndInstallUpdate({ url })
  } catch (e) {
    return { started: false, error: e?.message || 'Update download failed' }
  }
}

export function addUpdateProgressListener(callback) {
  if (!isNative || !NativeLauncher?.addListener) return () => {}
  let handle = null
  try {
    const res = NativeLauncher.addListener('onUpdateDownloadProgress', (data) => {
      if (typeof callback === 'function') callback(data?.progress ?? 0)
    })
    if (res && typeof res.then === 'function') {
      res.then((h) => { handle = h }).catch(() => {})
    } else {
      handle = res
    }
  } catch {}
  return () => {
    try {
      if (handle && typeof handle.remove === 'function') handle.remove()
    } catch {}
  }
}

export async function downloadModel(url, filename) {
  if (!isNative) return false
  try {
    return await NativeLauncher.downloadModel({ url, filename })
  } catch (e) {
    console.error('Failed to download model:', e)
    return { success: false, error: e.message }
  }
}

// ─── Native Hardware & System Controls ───────────────────
export async function getInstalledAppsCount() {
  if (!isNative) return 0
  try {
    const res = await NativeLauncher.getInstalledAppsCount()
    return res?.count || 0
  } catch {
    return 0
  }
}

export async function setFlashlight(enable = true) {
  if (!isNative) return false
  try {
    await NativeLauncher.setFlashlight({ enable })
    return true
  } catch {
    return false
  }
}

export async function openSystemSettings(type = 'main') {
  if (!isNative) return false
  try {
    await NativeLauncher.openSystemSettings({ setting: type, type })
    return true
  } catch {
    return false
  }
}

export async function getRingerMode() {
  if (!isNative) return 'normal'
  try {
    const res = await NativeLauncher.getRingerMode()
    return res?.mode || 'normal'
  } catch {
    return 'normal'
  }
}

export async function cycleRingerMode() {
  if (!isNative) return 'vibrate'
  try {
    const res = await NativeLauncher.cycleRingerMode()
    return res?.mode || 'normal'
  } catch {
    return 'normal'
  }
}

export async function getScreenTimeStats() {
  if (!isNative) return { granted: false, totalScreenTimeMs: 0, apps: [] }
  try {
    const res = await NativeLauncher.getScreenTimeStats()
    return res || { granted: false, totalScreenTimeMs: 0, apps: [] }
  } catch {
    return { granted: false, totalScreenTimeMs: 0, apps: [] }
  }
}

export async function setSoundMode(mode = 'normal') {
  if (!isNative) return false
  try {
    await NativeLauncher.setSoundMode({ mode })
    return true
  } catch {
    return false
  }
}

export async function dialNumber(number) {
  if (!isNative) return false
  try {
    await NativeLauncher.dialNumber({ number })
    return true
  } catch {
    return false
  }
}

export async function setTimer(seconds, label = 'Timer') {
  if (!isNative) return false
  try {
    await NativeLauncher.setTimer({ seconds, label })
    return true
  } catch {
    return false
  }
}

export async function openAppInfo(packageId) {
  if (!isNative) return false
  try {
    await NativeLauncher.openAppInfo({ packageId })
    return true
  } catch {
    return false
  }
}

export async function optimizeMemory() {
  if (!isNative) return { freedMb: 0 }
  try {
    return await NativeLauncher.optimizeMemory()
  } catch {
    return { freedMb: 0 }
  }
}

export async function setDoNotDisturb(enable = true) {
  if (!isNative) return false
  try {
    await NativeLauncher.setDoNotDisturb({ enable })
    return true
  } catch {
    return false
  }
}

export async function openCamera() {
  if (!isNative) return false
  try {
    await NativeLauncher.openCamera()
    return true
  } catch {
    return false
  }
}

export async function pickAndHideVaultMedia() {
  if (!isNative) return { hiddenCount: 0, removedCount: 0, unsupportedWeb: true }
  try {
    return await NativeLauncher.pickAndHideVaultMedia()
  } catch (e) {
    return { hiddenCount: 0, removedCount: 0, error: e?.message || 'Failed to hide media' }
  }
}

export async function restoreVaultFileToGallery(folder, fileName) {
  if (!isNative) return { restored: false }
  try {
    return await NativeLauncher.restoreVaultFileToGallery({ folder, fileName })
  } catch (e) {
    return { restored: false, error: e?.message || 'Restore failed' }
  }
}

export async function startScreenShare() {
  if (!isNative) return false
  try {
    await NativeLauncher.startScreenShare()
    return true
  } catch {
    return false
  }
}

export async function stopScreenShare() {
  if (!isNative) return false
  try {
    await NativeLauncher.stopScreenShare()
    return true
  } catch {
    return false
  }
}

export async function updateOverlayText(text) {
  if (!isNative) return false
  try {
    await NativeLauncher.updateOverlayText({ text })
    return true
  } catch {
    return false
  }
}

export async function toggleDND(enable = true) {
  if (!isNative) return false
  try {
    await NativeLauncher.toggleDND({ enable })
    return true
  } catch {
    return false
  }
}

export async function setBrightness(level = 50) {
  if (!isNative) return false
  try {
    await NativeLauncher.setBrightness({ level })
    return true
  } catch {
    return false
  }
}

export async function getBatteryLevel() {
  if (!isNative) return 100
  try {
    const res = await NativeLauncher.getBatteryLevel()
    return res?.level ?? 100
  } catch {
    return 100
  }
}

export async function setAudioVolume(direction = 'up') {
  if (!isNative) return false
  try {
    await NativeLauncher.setAudioVolume({ direction })
    return true
  } catch {
    return false
  }
}

export async function sendMessage(app = 'whatsapp', text = '') {
  if (!isNative) return false
  try {
    await NativeLauncher.sendMessage({ app, text })
    return true
  } catch {
    return false
  }
}

export async function requestNotificationAccess() {
  if (!isNative) return false
  try {
    await NativeLauncher.requestNotificationAccess()
    return true
  } catch {
    return false
  }
}

export async function isNotificationAccessGranted() {
  if (!isNative) return false
  try {
    const res = await NativeLauncher.isNotificationAccessGranted()
    return !!res?.granted
  } catch {
    return false
  }
}

export async function startOfflineSpeech() {
  if (!isNative) return false
  try {
    await NativeLauncher.startOfflineSpeech()
    return true
  } catch {
    return false
  }
}

export async function stopOfflineSpeech() {
  if (!isNative) return false
  try {
    await NativeLauncher.stopOfflineSpeech()
    return true
  } catch {
    return false
  }
}

export async function resolveWithPartial(text) {
  if (!isNative) return false
  try {
    await NativeLauncher.resolveWithPartial({ text })
    return true
  } catch {
    return false
  }
}

export async function executeSystemAction(action, param = '', speaker = false) {
  if (!isNative) return false
  try {
    await NativeLauncher.executeSystemAction({ action, param, speaker })
    return true
  } catch {
    return false
  }
}



export async function getDeviceSecurityPosture() {
  if (!isNative) return null
  try {
    return await NativeLauncher.getDeviceSecurityPosture()
  } catch (e) {
    console.warn('getDeviceSecurityPosture failed:', e)
    return null
  }
}

export async function replyToNotification(key, text) {
  if (!isNative || !key || !text) return { success: false }
  try {
    return await NativeLauncher.replyToNotification({ key, text })
  } catch (e) {
    console.warn('replyToNotification failed:', e)
    return { success: false }
  }
}

export async function performAccessibilityAction(action = 'lock_screen') {
  if (!isNative) return { success: true, simulated: true }
  try {
    return await NativeLauncher.performAccessibilityAction({ action })
  } catch (e) {
    console.warn('performAccessibilityAction failed:', e)
    return { success: false, needsPermission: true }
  }
}

export async function executeShellCommand(command) {
  if (!command || !command.trim()) return { output: '', exitCode: 0, durationMs: 0 }
  if (!isNative) {
    return {
      output: `[Web Simulation] $ ${command}\nLinux iris-cyber-node 6.1.75-android14 #1 SMP PREEMPT\nuid=10294(u0_a294) gid=10294(u0_a294) groups=3003(inet)`,
      exitCode: 0,
      durationMs: 12
    }
  }
  try {
    return await NativeLauncher.executeShellCommand({ command })
  } catch (e) {
    return { output: `Error: ${e.message || 'Shell execution failed'}`, exitCode: -1, durationMs: 0 }
  }
}

export async function saveCustomWallpaperNative(dataUri) {
  if (!isNative || !dataUri) return null
  try {
    const res = await NativeLauncher.saveCustomWallpaperNative({ dataUri })
    return res?.url || null
  } catch (e) {
    console.warn('saveCustomWallpaperNative failed:', e)
    return null
  }
}

export function addHomePressedListener(callback) {
  if (!isNative) return { remove: () => { } }
  try {
    return NativeLauncher.addListener('onHomePressed', callback)
  } catch {
    return { remove: () => { } }
  }
}

export function addVoiceAssistListener(callback) {
  if (!isNative) return { remove: () => { } }
  try {
    return NativeLauncher.addListener('onVoiceAssistTriggered', callback)
  } catch {
    return { remove: () => { } }
  }
}

export async function consumePendingVoiceAssist() {
  if (!isNative) return { triggered: false }
  try {
    return await NativeLauncher.consumePendingVoiceAssist()
  } catch {
    return { triggered: false }
  }
}

export async function getScreenContext() {
  if (!isNative) return { success: false, error: 'Web environment' }
  try {
    return await NativeLauncher.getScreenContext()
  } catch (e) {
    return { success: false, error: e.message }
  }
}

export async function injectTextToActiveInput(text) {
  if (!isNative || !text) return { success: false }
  try {
    return await NativeLauncher.injectTextToActiveInput({ text })
  } catch (e) {
    return { success: false, error: e.message }
  }
}

export async function toggleFloatingCopilot(enable) {
  if (!isNative) return { enabled: enable }
  try {
    return await NativeLauncher.toggleFloatingCopilot({ enable })
  } catch (e) {
    return { enabled: enable, error: e.message }
  }
}

export async function isFloatingCopilotEnabled() {
  if (!isNative) return { enabled: true, serviceRunning: false }
  try {
    return await NativeLauncher.isFloatingCopilotEnabled()
  } catch (e) {
    return { enabled: true, serviceRunning: false }
  }
}

export async function syncAIConfig(backend, apiKey, model, geminiKey, groqKey, groqModel) {
  if (!isNative) return { success: true }
  try {
    return await NativeLauncher.syncAIConfig({ backend, apiKey, model, geminiKey, groqKey, groqModel })
  } catch (e) {
    return { success: false }
  }
}

export async function clearAIKeys({ gemini = false, groq = false }) {
  if (!isNative) return false
  try {
    await NativeLauncher.clearAIKeys({ gemini, groq })
    return true
  } catch {
    return false
  }
}

export async function getLastScreenOff() {
  if (!isNative) return 0
  const res = await NativeLauncher.getLastScreenOff()
  return res?.time || 0
}

export function addScreenOffListener(callback) {
  if (!isNative) return null
  return NativeLauncher.addListener('screenOff', callback)
}

export async function getAIConfig() {
  if (!isNative) return { backend: 'GEMINI', geminiKey: '', groqKey: '', apiKey: '', model: 'gemini-2.5-flash', groqModel: 'llama-3.3-70b-versatile' }
  try {
    return await NativeLauncher.getAIConfig()
  } catch (e) {
    return { backend: 'GEMINI', geminiKey: '', groqKey: '', apiKey: '', model: 'gemini-2.5-flash', groqModel: 'llama-3.3-70b-versatile' }
  }
}

export async function getCopilotSettings() {
  if (!isNative) {
    return {
      enabled: true,
      opacity: 55,
      timeoutSec: 3,
      showOnHome: false,
      pillSize: 'NORMAL',
      edgeSide: 'RIGHT',
      autoKeyboard: true,
      onlyWhenTyping: false,
      userStyle: 'NATURAL',
      personaMode: 'AUTO',
      userBio: '',
      userName: '',
      clipboardTrigger: true,
      autoReplies: false,
      serviceRunning: false,
    }
  }
  try {
    return await NativeLauncher.getCopilotSettings()
  } catch (e) {
    return { enabled: true, opacity: 55, timeoutSec: 3, showOnHome: false, pillSize: 'NORMAL', edgeSide: 'RIGHT', autoKeyboard: true, onlyWhenTyping: false, userStyle: 'NATURAL', personaMode: 'AUTO', userBio: '', userName: '', clipboardTrigger: true, autoReplies: false, serviceRunning: false }
  }
}

export async function updateCopilotSettings(options) {
  if (!isNative) return { success: true }
  try {
    return await NativeLauncher.updateCopilotSettings(options)
  } catch (e) {
    return { success: false }
  }
}

export async function previewCopilotTrigger() {
  if (!isNative) return { success: true }
  try {
    return await NativeLauncher.previewCopilotTrigger()
  } catch (e) {
    return { success: false }
  }
}

export async function fetchNativeJson(url) {
  if (!isNative) return null
  try {
    const res = await NativeLauncher.fetchUrlJson({ url })
    if (res && res.status >= 200 && res.status < 300 && res.body) {
      return JSON.parse(res.body)
    }
    return null
  } catch {
    return null
  }
}

export async function consumeCopilotSavedItems() {
  if (!isNative) return { tasks: [], notes: [] }
  try {
    return await NativeLauncher.consumeCopilotSavedItems()
  } catch (e) {
    return { tasks: [], notes: [] }
  }
}

export async function playActivationTone() {
  if (!isNative) return { played: false }
  try {
    return await NativeLauncher.playActivationTone()
  } catch {
    return { played: false }
  }
}

export async function answerCall(speaker = false) {
  if (!isNative) return { success: true, simulated: true, speaker }
  try {
    return await NativeLauncher.answerCall({ speaker })
  } catch (e) {
    return { success: false, error: e.message }
  }
}

export async function endCall() {
  if (!isNative) return { success: true, simulated: true }
  try {
    return await NativeLauncher.endCall()
  } catch (e) {
    return { success: false, error: e.message }
  }
}

export async function setSpeakerphone(enable = true) {
  if (!isNative) return { success: true, speaker: enable }
  try {
    return await NativeLauncher.setSpeakerphone({ enable })
  } catch (e) {
    return { success: false, error: e.message }
  }
}

export async function setVolumeLevel(level = 50, stream = 'music') {
  if (!isNative) return { success: true, level }
  try {
    return await NativeLauncher.setVolumeLevel({ level, stream })
  } catch (e) {
    return { success: false, error: e.message }
  }
}

export function addCallStateListener(callback) {
  if (!isNative) return { remove: () => { } }
  try {
    return NativeLauncher.addListener('onCallStateChanged', callback)
  } catch {
    return { remove: () => { } }
  }
}

export async function getAssistantAndHomeRoleStatus() {
  if (!isNative) return { isDefaultHome: true, isDefaultAssistant: true }
  try {
    return await NativeLauncher.getAssistantAndHomeRoleStatus()
  } catch {
    return { isDefaultHome: false, isDefaultAssistant: false }
  }
}

export async function setDeveloperDebugMode(enable = false, minutes = 15) {
  if (!isNative) return { active: enable, remainingSec: enable ? minutes * 60 : 0 }
  try {
    return await NativeLauncher.setDeveloperDebugMode({ enable, minutes })
  } catch {
    return { active: false, remainingSec: 0 }
  }
}

export async function getDeveloperDebugStatus() {
  if (!isNative) return { active: false, remainingSec: 0 }
  try {
    return await NativeLauncher.getDeveloperDebugStatus()
  } catch {
    return { active: false, remainingSec: 0 }
  }
}

export async function clickScreenElement(text = '') {
  if (!isNative) return { success: false, matchedText: '' }
  try {
    return await NativeLauncher.clickScreenElement({ text })
  } catch {
    return { success: false, matchedText: '' }
  }
}

export async function toggleQuickSetting(tile = '') {
  if (!isNative) return { success: false, matchedTile: '' }
  try {
    return await NativeLauncher.toggleQuickSetting({ tile })
  } catch {
    return { success: false, matchedTile: '' }
  }
}

export async function launchSplitScreenPair(firstPackage = '', secondPackage = '') {
  if (!isNative) return { success: false }
  try {
    return await NativeLauncher.launchSplitScreenPair({ firstPackage, secondPackage })
  } catch {
    return { success: false }
  }
}

export async function getUniversalDeviceProfile() {
  if (!isNative) {
    return {
      manufacturer: 'Browser',
      brand: 'Web',
      model: 'Simulator',
      cutoutType: 'CENTER_HOLE',
      cutoutGapWidthDp: 44,
      recommendedWidthDp: 212,
      recommendedHeightDp: 35,
      recommendedTopMarginDp: 6,
      refreshRate: 60,
    }
  }
  try {
    return await NativeLauncher.getUniversalDeviceProfile()
  } catch {
    return null
  }
}

export async function syncActivationConfig(mode = 'SYSTEM_ASSIST', shakeSensitivity = 'NORMAL') {
  if (!isNative) return { success: true }
  try {
    return await NativeLauncher.syncActivationConfig({ mode, shakeSensitivity })
  } catch {
    return { success: false }
  }
}

export async function executeAutonomousTask(command = '') {
  if (!isNative || !command) return { handled: false }
  try {
    return await NativeLauncher.executeAutonomousTask({ command })
  } catch {
    return { handled: false }
  }
}

export async function setSoftInputMode(mode = 'adjustNothing') {
  if (!isNative) return { success: true }
  try {
    return await NativeLauncher.setSoftInputMode({ mode })
  } catch {
    return { success: false }
  }
}

export function subscribeToVoiceAssistTrigger(callback) {
  if (!isNative || !NativeLauncher?.addListener) return () => {}
  let handle = null
  let disposed = false
  try {
    const res = NativeLauncher.addListener('onVoiceAssistTriggered', (data) => {
      if (!disposed && typeof callback === 'function') callback(data)
    })
    if (res && typeof res.then === 'function') {
      res.then((h) => {
        if (disposed) {
          try { h?.remove?.() } catch {}
        } else {
          handle = h
        }
      }).catch(() => {})
    } else {
      handle = res
    }
  } catch {}
  return () => {
    disposed = true
    try {
      if (handle && typeof handle.remove === 'function') handle.remove()
    } catch {}
  }
}

export async function getAppsPermissionsAudit(packages = []) {
  if (!isNative || !NativeLauncher?.getAppsPermissionsAudit) return { permissions: {}, auditedCount: 0, supported: false }
  try {
    const res = await NativeLauncher.getAppsPermissionsAudit({ packages })
    return { ...(res || {}), supported: true }
  } catch {
    return { permissions: {}, auditedCount: 0, supported: false }
  }
}

export async function pingHost(host) {
  if (!isNative) return null
  try {
    return await NativeLauncher.pingHost({ host })
  } catch {
    return null
  }
}

export async function getWifiDiagnostics() {
  if (!isNative || !NativeLauncher?.getWifiDiagnostics) return { supported: false }
  try {
    const res = await NativeLauncher.getWifiDiagnostics()
    return { ...(res || {}), supported: true }
  } catch (e) {
    return { supported: false, error: e?.message || 'Unavailable' }
  }
}
