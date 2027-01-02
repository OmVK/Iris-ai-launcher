import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}
globalThis.window = new EventTarget()
globalThis.calls = []

const fakeBridge = {
  name: 'fake-bridge',
  setup(b) {
    b.onLoad({ filter: /components\/LauncherPlugin\.js$/ }, () => ({
      contents: `
        const note = (name, value) => async (...args) => { globalThis.calls.push([name, ...args]); return value }
        export const isNative = false
        export const launchApp = note('launchApp', true)
        export const launchAppShortcut = note('launchAppShortcut', true)
        export const revokeVaultSession = note('revokeVaultSession', {})
        export const setVaultPackages = note('setVaultPackages', {})
        export const clearArchivedNotifications = note('clearArchived', {})
        export const deleteArchivedNotification = note('deleteArchived', {})
        export const getInstalledApps = note('getInstalledApps', [])
        export const getSystemWallpaper = note('getSystemWallpaper', null)
        export const saveCustomWallpaperNative = note('saveWallpaper', null)
      `,
    }))
  },
}

const bundled = await build({
  stdin: {
    contents: `
      export * from './src/utils/lockedLaunch.js'
      export * from './src/utils/appClickRouter.js'
      export * from './src/utils/lockMessage.js'
      export * from './src/utils/searchExclusions.js'
      export * from './src/stores/notificationStore.js'
      export { useAppStore } from './src/stores/appStore.js'
      export { useAppsStore } from './src/stores/appsStore.js'
    `,
    resolveDir: new URL('..', import.meta.url).pathname,
  },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', plugins: [fakeBridge],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(process.cwd() + '/');" },
})
const app = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)
const { useAppStore, useAppsStore, useNotificationStore } = app

const launches = () => calls.filter(([name]) => name.startsWith('launch'))
const message = (packageId, text, user = 0) => ({ packageId, title: 'Sam', text, key: `${user}|${packageId}|1|null|100` })
const texts = () => useNotificationStore.getState().history.map(n => n.text)

beforeEach(() => {
  useAppStore.setState({ lockedApps: [], isVaultUnlocked: false, showChronoLock: false, chronoTarget: null })
  useAppsStore.setState({ installedApps: [] })
  useNotificationStore.getState().clearHistory()
  calls.length = 0
})

test('a locked app and its shortcuts show the PIN screen instead of opening', async () => {
  useAppStore.getState().setAppLocked('com.chat', true)
  assert.deepEqual(await app.openAppGuarded('com.chat', 'Chat'), { launched: false, locked: true })
  assert.deepEqual(useAppStore.getState().chronoTarget, { packageId: 'com.chat', label: 'Chat' })
  assert.equal(useAppStore.getState().showChronoLock, true)
  assert.equal((await app.openShortcutGuarded('com.chat', 's1')).locked, true)
  assert.deepEqual(useAppStore.getState().chronoTarget, { packageId: 'com.chat', shortcutId: 's1' })
  assert.deepEqual(launches(), [])
  assert.equal((await app.openAppGuarded('com.chat__u10')).launched, true)
  useAppStore.setState({ isVaultUnlocked: true })
  assert.equal((await app.openAppGuarded('com.chat')).launched, true)
})

test('a tap on a locked app never opens it when no PIN handler is given', () => {
  const opened = []
  const ctx = { launchApp: (id) => opened.push(id), lockedApps: ['com.chat'] }
  assert.equal(app.routeAppClick({ packageId: 'com.chat' }, ctx), false)
  assert.equal(app.routeAppClick({ packageId: 'com.mail' }, ctx), true)
  assert.deepEqual(opened, ['com.mail'])
})

test('a lock comes off only after the PIN, and the vault stays locked', () => {
  const { setAppLocked } = useAppStore.getState()
  setAppLocked('com.chat', true)
  setAppLocked('com.mail', true)
  app.askToRemoveLock({ packageId: 'com.chat', label: 'Chat' })
  assert.deepEqual(useAppStore.getState().lockedApps, ['com.chat', 'com.mail'])
  assert.equal(app.finishWithoutVault(useAppStore.getState().chronoTarget), true)
  assert.deepEqual(useAppStore.getState().lockedApps, ['com.mail'])
  assert.equal(useAppStore.getState().isVaultUnlocked, false)
  assert.equal(calls.some(([name]) => name === 'revokeVaultSession'), true)
  for (const target of [null, 'private', 'chrono_key', { packageId: 'com.mail' }]) assert.equal(app.finishWithoutVault(target), false)
})

test('locking twice keeps the lock and says what happened', () => {
  const { setAppLocked } = useAppStore.getState()
  assert.equal(setAppLocked('com.chat', true), true)
  assert.equal(setAppLocked('com.chat', true), false)
  assert.deepEqual(useAppStore.getState().lockedApps, ['com.chat'])
  assert.match(app.lockMessage('Chat', { added: true, hasPin: true }), /SECURED/)
  assert.match(app.lockMessage('Chat', { added: true, hasPin: false }), /NO PIN YET/)
  assert.match(app.lockMessage('Chat', { added: false, hasPin: true }), /ALREADY LOCKED/)
})

test('messages of a locked app are hidden, kept through a clear, and come back', () => {
  const notes = useNotificationStore.getState()
  notes.recordNotification(message('com.chat', 'secret'))
  notes.recordNotification(message('com.mail', 'hello'))
  useNotificationStore.setState({ activeNotification: { packageId: 'com.chat' } })
  useAppStore.getState().setAppLocked('com.chat', true)
  assert.deepEqual(texts(), ['hello'])
  assert.equal(useNotificationStore.getState().activeNotification, null)
  notes.recordNotification(message('com.chat', 'secret two'))
  assert.equal(useNotificationStore.getState().activeNotification, null)
  useAppStore.setState({ isVaultUnlocked: true })
  assert.deepEqual(texts(), ['hello'])
  notes.clearHistory()
  assert.deepEqual(texts(), [])
  useAppStore.getState().setAppLocked('com.chat', false)
  assert.deepEqual(texts(), ['secret two', 'secret'])
})

test('an app and its clone are hidden and opened separately', () => {
  useAppsStore.setState({ installedApps: [{ packageId: 'com.chat' }, { packageId: 'com.chat__u11' }] })
  const notes = useNotificationStore.getState()
  notes.recordNotification(message('com.chat', 'main'))
  notes.recordNotification(message('com.chat', 'clone', 95))
  const clone = useNotificationStore.getState().history.find(n => n.text === 'clone')
  assert.equal(app.notificationAppId(clone), 'com.chat__u11')
  useAppStore.getState().setAppLocked('com.chat__u11', true)
  assert.deepEqual(texts(), ['main'])
  useAppStore.setState({ lockedApps: ['com.chat'] })
  assert.deepEqual(texts(), ['clone'])
  useAppsStore.setState({ installedApps: [] })
  useAppStore.setState({ lockedApps: ['com.chat__u11'] })
  assert.deepEqual(texts(), ['main'])
})

test('the app key from Android keeps an app and its clone apart', () => {
  useAppStore.setState({ lockedApps: ['com.whatsapp'] })
  const isHidden = (appKey) => app.isNotificationHidden({ packageId: 'com.whatsapp', appKey, key: appKey.includes('__u') ? '95|x' : '0|x' })
  assert.equal(isHidden('com.whatsapp'), true)
  assert.equal(isHidden('com.whatsapp__u10'), false)
  useAppStore.setState({ lockedApps: ['com.whatsapp__u10'] })
  assert.equal(isHidden('com.whatsapp'), false)
  assert.equal(isHidden('com.whatsapp__u10'), true)
})

test('search leaves out locked and hidden apps, also their App Info', () => {
  store.set('iris_locked_apps', '["a.locked"]')
  store.set('iris_hidden_apps', '["a.hidden"]')
  assert.deepEqual([...app.appsKeptOutOfSearch()], ['a.locked', 'a.hidden'])
  store.set('iris_locked_apps', 'broken')
  assert.deepEqual([...app.appsKeptOutOfSearch()], ['a.hidden'])
})
