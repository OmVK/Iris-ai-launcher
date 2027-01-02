import { callNative } from '../components/LauncherPlugin'
import WallpaperManager from './WallpaperManager'

const MAX_PHOTO = 8000000
const PHOTO_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/

const isSwitch = (v) => typeof v === 'boolean'
const isChoice = (v) => typeof v === 'string' && /^[A-Z_]{1,24}$/.test(v)
const isText = (v) => typeof v === 'string' && v.length <= 4000
const isNumber = (max) => (v) => Number.isInteger(v) && v >= 0 && v <= max

const COPILOT_SETTINGS = {
  enabled: isSwitch,
  showOnHome: isSwitch,
  autoKeyboard: isSwitch,
  onlyWhenTyping: isSwitch,
  clipboardTrigger: isSwitch,
  opacity: isNumber(100),
  timeoutSec: isNumber(60),
  pillSize: isChoice,
  edgeSide: isChoice,
  userStyle: isChoice,
  personaMode: isChoice,
  copilotStyle: isChoice,
}
const COPILOT_PERSONAL = { userName: isText, userBio: isText }

export function pickCopilotSettings(settings, { includePersonalData = false } = {}) {
  const rules = includePersonalData ? { ...COPILOT_SETTINGS, ...COPILOT_PERSONAL } : COPILOT_SETTINGS
  return Object.fromEntries(Object.entries(rules)
    .filter(([key, isValid]) => isValid(settings?.[key]))
    .map(([key]) => [key, settings[key]]))
}

export function changedSettings(saved, current) {
  return Object.fromEntries(Object.entries(saved).filter(([key, value]) => current?.[key] !== value))
}

export const isPhoto = (value) => typeof value === 'string' && value.length <= MAX_PHOTO && PHOTO_RE.test(value)

async function readPhoto(url) {
  if (url.startsWith('data:')) return url
  const response = await fetch(url)
  if (!response.ok) throw new Error('The wallpaper photo could not be read')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const type = bytes[0] === 0x89 ? 'png' : bytes[0] === 0x52 ? 'webp' : 'jpeg'
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return `data:image/${type};base64,${btoa(binary)}`
}

export async function collectBackupExtras({ includePersonalData = false } = {}) {
  const extras = {}
  const missing = []

  const copilot = await callNative('getCopilotSettings')
  if (copilot.success) extras.copilot = pickCopilotSettings(copilot, { includePersonalData })
  else missing.push('Copilot settings')

  const url = WallpaperManager.getCustomWallpaper()
  if (url) {
    const photo = await readPhoto(url).catch(() => null)
    if (isPhoto(photo)) extras.wallpaperPhoto = photo
    else missing.push('wallpaper photo')
  }
  return { extras, missing }
}

export async function restoreBackupExtras(extras) {
  let restored = 0
  let failed = 0
  const count = (ok) => { if (ok) restored++; else failed++ }

  if (extras?.copilot) {
    const saved = pickCopilotSettings(extras.copilot, { includePersonalData: true })
    const changes = changedSettings(saved, await callNative('getCopilotSettings'))
    count(Object.keys(changes).length === 0 || (await callNative('updateCopilotSettings', changes)).success)
  }
  if (extras?.wallpaperPhoto) {
    count(isPhoto(extras.wallpaperPhoto) && await WallpaperManager.setCustomWallpaper(extras.wallpaperPhoto))
  }
  return { restored, failed }
}
