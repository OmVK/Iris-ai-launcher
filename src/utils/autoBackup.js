import { registerPlugin } from '@capacitor/core'
import { createBackupText } from './BackupManager'
import { isBackupDue, replaceBackup } from './backupSchedule'
import { SecureStorage } from './secureStorage'

const IrisBackup = registerPlugin('IrisBackup')
const STATE_KEY = 'iris_auto_backup'
const PASSWORD_KEY = 'iris_auto_backup_secret'
export const AUTO_BACKUP_EVENT = 'iris-auto-backup-changed'

export function readAutoBackup() {
  try {
    return { interval: 'OFF', files: [], ...JSON.parse(localStorage.getItem(STATE_KEY)) }
  } catch {
    return { interval: 'OFF', files: [] }
  }
}

export function updateAutoBackup(changes) {
  const next = { ...readAutoBackup(), ...changes }
  localStorage.setItem(STATE_KEY, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent(AUTO_BACKUP_EVENT))
  return next
}

export async function chooseBackupFolder() {
  const { uri, name } = await IrisBackup.pickFolder()
  return uri ? updateAutoBackup({ folder: uri, folderName: name, lastTryAt: 0, lastError: '' }) : null
}

export async function setBackupPassword(password) {
  if (password) {
    await SecureStorage.setItem(PASSWORD_KEY, password)
    if (await SecureStorage.getItem(PASSWORD_KEY) !== password) throw new Error('The password could not be saved.')
  } else {
    await SecureStorage.removeItem(PASSWORD_KEY)
  }
  updateAutoBackup({ encrypted: Boolean(password) })
}

async function saveBackup() {
  const { folder, encrypted, files } = updateAutoBackup({ lastTryAt: Date.now() })
  try {
    const password = encrypted ? await SecureStorage.getItem(PASSWORD_KEY) : ''
    if (encrypted && !password) throw new Error('The backup password could not be read. Please set it again.')
    const { text: data, missing } = await createBackupText(password)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const write = async () => (await IrisBackup.write({ folder, name: `iris-auto-backup-${stamp}.json`, data })).uri
    const kept = await replaceBackup(files, write, uri => IrisBackup.remove({ uri }))
    updateAutoBackup({ files: kept, lastAt: Date.now(), lastSize: data.length, lastError: missing.length > 0 ? `Saved without your ${missing.join(' and ')}.` : '' })
  } catch (e) {
    console.warn('Automatic backup failed:', e)
    updateAutoBackup({ lastError: e?.message || 'The backup could not be saved.' })
  }
}

let running = null

export function backUpNow() {
  running ||= saveBackup().finally(() => { running = null })
  return running
}

export async function backUpIfDue() {
  if (isBackupDue(readAutoBackup())) await backUpNow()
}
