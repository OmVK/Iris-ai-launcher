import { fetchNativeJson, getInstalledApkSha256, isNative } from '../components/LauncherPlugin'
import { useAppStore } from '../stores/appStore'
import { APP_VERSION } from './constants'
import PowerSaveManager from './PowerSaveManager'
import { GITHUB_LATEST_RELEASE_API, isCheckDue, parseGithubRelease } from './updateChecker'

const LAST_CHECK_KEY = 'iris_update_last_check'
const FOUND_KEY = 'iris_update_found'
const AUTO_KEY = 'iris_update_auto_check'

export const isAutoCheckOn = () => localStorage.getItem(AUTO_KEY) !== 'false'
export const setAutoCheck = (on) => localStorage.setItem(AUTO_KEY, String(on))

async function fetchRelease() {
  const json = isNative ? await fetchNativeJson(GITHUB_LATEST_RELEASE_API) : null
  if (json) return json
  const res = await fetch(GITHUB_LATEST_RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } })
  return res.ok ? res.json() : null
}

async function readRelease(release) {
  // eslint-disable-next-line no-undef
  const info = parseGithubRelease(release, APP_VERSION, __IRIS_BUILD_TIME__, await getInstalledApkSha256())
  if (!info) return null
  if (info.hasUpdate) localStorage.setItem(FOUND_KEY, JSON.stringify(release))
  else localStorage.removeItem(FOUND_KEY)
  useAppStore.getState().setUpdateInfo(info.hasUpdate ? info : null)
  return info
}

export async function checkForUpdate() {
  const info = await readRelease(await fetchRelease())
  if (info) localStorage.setItem(LAST_CHECK_KEY, String(Date.now()))
  return info
}

export async function restoreFoundUpdate() {
  try {
    const saved = localStorage.getItem(FOUND_KEY)
    if (saved) await readRelease(JSON.parse(saved))
  } catch {
    localStorage.removeItem(FOUND_KEY)
  }
}

let lastTry = 0

export async function checkForUpdateIfDue(now = Date.now()) {
  const wait = PowerSaveManager.getPollingInterval('updateCheckPollMs')
  if (!isAutoCheckOn() || !isCheckDue(localStorage.getItem(LAST_CHECK_KEY), now, wait)) return
  if (now - lastTry < 60 * 60 * 1000) return
  lastTry = now
  try {
    await checkForUpdate()
  } catch (e) {
    console.warn('Automatic update check failed:', e)
  }
}
