import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { APP_VERSION } from './constants'
import { encryptBackupPayload, decryptBackupPayload } from './encryptedBackup'
import { PERSONAL_DATA_KEYS, mergeSavedData } from './backupMerge'
import { collectBackupExtras, restoreBackupExtras } from './backupExtras'
import WallpaperManager from './WallpaperManager'
import { SETTING_KEYS } from './settingKeys'
import { isProtectedKey, secureDataReady, SecureStorage, VAULT_FILES_KEY } from './secureStorage'

const BACKUP_VERSION = 1

const staysOnThisPhone = (key) => /^(ks_|iris_enc_|iris_auto_backup|iris_update_)|api_key|token|secret/.test(key)

async function createBackupBundle({ includePersonalData = false } = {}) {
  const bundle = {
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    stores: {},
    localStorage: {},
  }

  // Snapshot all non-secret localStorage settings (theme, grid, dock, widgets, folders, tasks, gestures, etc.)
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key) continue
      if (key === 'custom_wallpaper' || key === 'system_wallpaper' || key.startsWith('CapacitorStorage') || isProtectedKey(key)) continue
      if (staysOnThisPhone(key)) continue
      const val = localStorage.getItem(key)
      if (val !== null && val.length < 500000) {
        bundle.localStorage[key] = val
      }
    }
  } catch {}

  try {
    const { keys } = await Preferences.keys()
    for (const key of keys) {
      if (key.startsWith('CapacitorStorage')) continue
      if (key === 'custom_wallpaper' || key === 'system_wallpaper' || isProtectedKey(key)) continue
      if (staysOnThisPhone(key)) continue
      const { value } = await Preferences.get({ key })
      if (value !== null && !(key in bundle.localStorage)) {
        bundle.localStorage[key] = value
      }
    }
  } catch {}

  if (includePersonalData) {
    await secureDataReady
    for (const key of [...PERSONAL_DATA_KEYS, VAULT_FILES_KEY]) {
      const value = localStorage.getItem(key)
      if (value) bundle.localStorage[key] = value
      else if (SecureStorage.hasStored(key)) throw new Error('Some of your data could not be unlocked. Restart IRIS and try again.')
    }
  }

  const storeKeys = [
    'iris_ds_app_positions_positions',
    'iris_ds_folders_folders',
    'iris_ds_widgets_active_ids',
    'iris_ds_widgets_custom',
    'iris_ds_gestures_gestures',
    'iris_ds_hidden_apps_hidden',
    'iris_ds_locked_apps_locked',
    'iris_ds_badges_counts',
    'iris_ds_badges_total',
    'iris_ds_sessions_sessions',
  ]

  for (const key of storeKeys) {
    const { value } = await Preferences.get({ key })
    if (value !== null) {
      bundle.stores[key] = value
    }
  }

  const { extras, missing } = await collectBackupExtras({ includePersonalData })
  bundle.extras = extras
  return { bundle, missing }
}

export async function createBackupText(password) {
  const { bundle, missing } = await createBackupBundle({ includePersonalData: Boolean(password) })
  return { text: JSON.stringify(password ? await encryptBackupPayload(bundle, password) : bundle), missing }
}

export async function exportBackup(filename) {
  try {
    const { bundle, missing } = await createBackupBundle()
    const json = JSON.stringify(bundle, null, 2)
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const name = filename || `iris-backup-${timestamp}.json`

    if (Capacitor.isNativePlatform()) {
      await Filesystem.writeFile({
        path: name,
        data: json,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      })
      return { success: true, path: `Documents/${name}`, size: json.length, missing }
    } else {
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      return { success: true, path: name, size: json.length, missing }
    }
  } catch (e) {
    console.error('Backup export failed:', e)
    return { success: false, error: e.message }
  }
}

export async function exportEncryptedBackup(password, filename) {
  try {
    const { bundle, missing } = await createBackupBundle({ includePersonalData: true })
    const envelope = await encryptBackupPayload(bundle, password)
    const json = JSON.stringify(envelope, null, 2)
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const name = filename || `iris-backup-encrypted-${timestamp}.json`

    if (Capacitor.isNativePlatform()) {
      await Filesystem.writeFile({
        path: name,
        data: json,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      })
      return { success: true, path: `Documents/${name}`, size: json.length, encrypted: true, missing }
    } else {
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      return { success: true, path: name, size: json.length, encrypted: true, missing }
    }
  } catch (e) {
    console.error('Encrypted backup export failed:', e)
    return { success: false, error: e.message }
  }
}

export async function importBackup(filePathOrJson, options = {}) {
  try {
    let json = ''
    if (typeof filePathOrJson === 'string' && filePathOrJson.trim().startsWith('{')) {
      json = filePathOrJson
    } else if (Capacitor.isNativePlatform()) {
      const result = await Filesystem.readFile({
        path: filePathOrJson,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      })
      json = result.data
    } else {
      throw new Error('This backup file is not valid')
    }

    let bundle = JSON.parse(json)
    if (bundle?.format === 'iris-encrypted-backup') {
      if (!options?.password) {
        return { success: false, needsPassword: true, error: 'Password required to decrypt backup.' }
      }
      bundle = await decryptBackupPayload(bundle, options.password)
    }

    if (!bundle.version || bundle.version > BACKUP_VERSION) {
      return { success: false, error: `Incompatible backup version: ${bundle.version}` }
    }

    await secureDataReady
    let migratedCount = 0
    let failedCount = 0

    const extras = await restoreBackupExtras(bundle.extras)
    migratedCount += extras.restored
    failedCount += extras.failed

    for (const [key, value] of Object.entries(bundle.localStorage || {})) {
      try {
        if (staysOnThisPhone(key)) continue
        if (key === 'wallpaper' && value === 'CUSTOM' && !WallpaperManager.getCustomWallpaper()) continue
        if (isProtectedKey(key)) {
          const merged = mergeSavedData(key, localStorage.getItem(key), value)
          localStorage.setItem(key, merged)
          await SecureStorage.whenSaved(key)
          if (await SecureStorage.getItem(key) !== merged) throw new Error(`${key} was not saved`)
        } else {
          localStorage.setItem(key, value)
          try { await Preferences.set({ key, value }) } catch {}
        }
        migratedCount++
      } catch (e) {
        failedCount++
        console.warn('Backup entry could not be restored:', key, e)
      }
    }

    for (const [key, value] of Object.entries(bundle.stores || {})) {
      try {
        await Preferences.set({ key, value })
        migratedCount++
      } catch (e) { /* skip */ }
    }

    return { success: true, migratedCount, failedCount, createdAt: bundle.createdAt, appVersion: bundle.appVersion }
  } catch (e) {
    console.error('Backup import failed:', e)
    return { success: false, error: e.message }
  }
}

export async function resetToDefaults() {
  await Promise.all(SETTING_KEYS.map(key => {
    localStorage.removeItem(key)
    return Preferences.remove({ key })
  }))
  return { success: true }
}

export async function getBackupInfo(filePath) {
  try {
    let json
    if (Capacitor.isNativePlatform()) {
      const result = await Filesystem.readFile({
        path: filePath,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      })
      json = result.data
    } else {
      return null
    }

    const bundle = JSON.parse(json)
    if (bundle?.format === 'iris-encrypted-backup') {
      return {
        version: bundle.version,
        encrypted: true,
        cipher: bundle.cipher,
        kdf: bundle.kdf,
        size: json.length,
      }
    }
    return {
      version: bundle.version,
      createdAt: bundle.createdAt,
      appVersion: bundle.appVersion,
      storeCount: Object.keys(bundle.stores || {}).length,
      settingCount: Object.keys(bundle.localStorage || {}).length,
      size: json.length,
    }
  } catch {
    return null
  }
}
