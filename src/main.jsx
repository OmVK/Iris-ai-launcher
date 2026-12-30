import { ErrorBoundary } from './ErrorBoundary.jsx'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './index.css'
import { Preferences } from '@capacitor/preferences'
import { useAIStore } from './stores/aiStore'
import { isProtectedKey, SecureStorage, VAULT_FILES_KEY } from './utils/secureStorage'
import { encryptExistingMedia } from './utils/vaultMedia'
import { TASKS_CHANGED_EVENT } from './utils/taskReminders'

window.useGlobalHudIcons = localStorage.getItem('use_global_hud_icons') !== 'false'

const scheduleIdle = typeof requestIdleCallback === 'function'
  ? (cb) => requestIdleCallback(cb, { timeout: 4000 })
  : (cb) => setTimeout(cb, 300)

function setupStorageBridge() {
  const originalSetItem = localStorage.setItem
  localStorage.setItem = function (key, value) {
    if (key.startsWith('CapacitorStorage')) {
      try { originalSetItem.apply(this, arguments) } catch (e) { if (e.name !== 'QuotaExceededError' && e.code !== 22 && e.code !== 1014) console.warn('CapacitorStorage setItem error:', e) }
      return
    }
    if (key === 'iris_day_tasks') window.dispatchEvent(new CustomEvent(TASKS_CHANGED_EVENT))
    try { originalSetItem.apply(this, arguments) } catch (e) { if (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014) console.warn('LocalStorage Quota Exceeded:', e) }
    if (key !== 'custom_wallpaper' && !isProtectedKey(key)) {
      Preferences.set({ key, value: String(value) }).catch(console.error)
    }
  }

  const originalRemoveItem = localStorage.removeItem
  localStorage.removeItem = function (key) {
    originalRemoveItem.apply(this, arguments)
    if (!key.startsWith('CapacitorStorage') && !isProtectedKey(key)) {
      Preferences.remove({ key }).catch(console.error)
    }
  }

  const originalClear = localStorage.clear
  localStorage.clear = function () {
    originalClear.apply(this, arguments)
    Preferences.clear().catch(console.error)
  }
}

async function vaultFilesAreEncrypted() {
  if (SecureStorage.hasStored(VAULT_FILES_KEY)) return true
  const { value } = await Preferences.get({ key: VAULT_FILES_KEY })
  if (!value) return true
  localStorage.setItem(VAULT_FILES_KEY, value)
  return SecureStorage.whenSaved(VAULT_FILES_KEY)
}

async function removePlainCopy(key) {
  try {
    if (key === VAULT_FILES_KEY && !(await vaultFilesAreEncrypted())) return
    await Preferences.remove({ key })
  } catch {}
}

async function hydrateAsyncState() {
  try {
    const [{ keys }] = await Promise.all([
      Preferences.keys(),
      useAIStore.getState().loadKeys().catch((e) => console.warn('Failed to load secure keys:', e)),
    ])
    const criticalKeys = ['iris_setup_complete', 'system_llm_backend', 'gemini_model', 'theme_color', 'glass_opacity', 'wallpaper', 'installed_apps']
    const toRemove = []
    const toFetch = []

    for (const key of keys) {
      if (key.startsWith('CapacitorStorage') || key === 'custom_wallpaper' || isProtectedKey(key)) {
        toRemove.push(key)
      } else if (criticalKeys.some(ck => key.startsWith(ck) || key === ck)) {
        toFetch.push(key)
      }
    }

    await Promise.all([
      ...toRemove.map(removePlainCopy),
      ...toFetch.map(async (key) => {
        const { value } = await Preferences.get({ key })
        if (value !== null && value !== localStorage.getItem(key)) {
          try { localStorage.setItem(key, value) } catch (e) { if (e.name !== 'QuotaExceededError') console.warn(`Failed to sync ${key}`, e) }
        }
      }),
    ])
  } catch (e) {
    console.error('Failed to initialize capacitor preferences bridge', e)
  }

  scheduleIdle(() => {
    deferBackgroundSync()
    encryptExistingMedia()
  })
}

async function deferBackgroundSync() {
  try {
    const keysResult = await Preferences.keys()
    const skipPrefixes = ['CapacitorStorage', 'iris_ds_']
    const skipExact = ['custom_wallpaper', 'installed_apps', 'system_llm_backend', 'gemini_model', 'theme_color', 'glass_opacity', 'wallpaper']
    const keysToSync = keysResult.keys.filter(key =>
      !skipPrefixes.some(p => key.startsWith(p)) &&
      !skipExact.includes(key) &&
      !isProtectedKey(key)
    )

    await Promise.all(keysToSync.map(async (key) => {
      const { value } = await Preferences.get({ key })
      if (value !== null && value !== localStorage.getItem(key)) {
        try { localStorage.setItem(key, value) } catch (e) { /* quota */ }
      }
    }))

    const cw = localStorage.getItem('custom_wallpaper')
    if (cw && cw.length > 3000000) {
      localStorage.removeItem('custom_wallpaper')
    }
  } catch (e) {
    console.warn('Background sync failed:', e)
  }
}

setupStorageBridge()

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
)

hydrateAsyncState()
