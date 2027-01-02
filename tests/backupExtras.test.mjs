import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  key: (i) => [...store.keys()][i] ?? null,
  get length() { return store.size },
}
globalThis.window = new EventTarget()
globalThis.phone = { copilot: {}, readable: true, updates: [], photo: null }

const modules = {
  'components/LauncherPlugin.js': `
    export const isNative = true
    export const callNative = async (name, args) => {
      if (name === 'getCopilotSettings') return globalThis.phone.readable ? { ...globalThis.phone.copilot, success: true } : { success: false }
      globalThis.phone.updates.push(args)
      Object.assign(globalThis.phone.copilot, args)
      return { success: true }
    }
    export const saveCustomWallpaperNative = async (uri) => { globalThis.phone.photo = uri; return 'https://localhost/__iris_wallpaper__?t=2' }`,
  '@capacitor/core': `export const Capacitor = { isNativePlatform: () => true }; export const registerPlugin = () => ({})`,
  '@capacitor/preferences': `export const Preferences = { keys: async () => ({ keys: [] }), get: async () => ({ value: null }), set: async () => {}, remove: async () => {} }`,
  '@capacitor/filesystem': `export const Filesystem = {}; export const Directory = {}; export const Encoding = {}`,
  'secureStorage.js': `
    export const VAULT_FILES_KEY = 'vault_files'
    export const isProtectedKey = () => false
    export const secureDataReady = Promise.resolve()
    export const SecureStorage = { hasStored: () => false }`,
}
const bundled = await build({
  stdin: {
    contents: `export * from './src/utils/BackupManager.js'; export * from './src/utils/backupExtras.js'`,
    resolveDir: new URL('..', import.meta.url).pathname,
  },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error',
  plugins: [{
    name: 'fake-phone',
    setup(b) {
      b.onResolve({ filter: /^@capacitor\// }, ({ path }) => ({ path, namespace: 'fake' }))
      b.onLoad({ filter: /.*/, namespace: 'fake' }, ({ path }) => ({ contents: modules[path] }))
      b.onLoad({ filter: /(components\/LauncherPlugin|utils\/secureStorage)\.js$/ }, ({ path }) => ({ contents: modules[Object.keys(modules).find(k => path.endsWith(k))] }))
    },
  }],
})
const { createBackupText, importBackup, isPhoto, pickCopilotSettings } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)

const jpeg = (size) => { const b = new Uint8Array(size).fill(7); b.set([0xff, 0xd8, 0xff]); return b }
const COPILOT = { enabled: true, opacity: 70, timeoutSec: 5, showOnHome: false, pillSize: 'LARGE', edgeSide: 'LEFT', autoKeyboard: true, onlyWhenTyping: true, userStyle: 'DIRECT', personaMode: 'AUTO', clipboardTrigger: false, copilotStyle: 'KEYBOARD_BAR', userName: 'Sam', userBio: 'Likes tea', autoReplies: true, serviceRunning: true }
const newPhone = () => {
  store.clear()
  globalThis.phone = { copilot: { ...COPILOT, opacity: 55, pillSize: 'NORMAL', userName: '', userBio: '', autoReplies: false }, readable: true, updates: [], photo: null }
}

beforeEach(() => {
  store.clear()
  globalThis.phone = { copilot: { ...COPILOT }, readable: true, updates: [], photo: null }
  store.set('wallpaper', 'CUSTOM')
  store.set('custom_wallpaper', 'https://localhost/__iris_wallpaper__?t=1')
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => jpeg(1500000).buffer })
})

test('a plain backup restores Copilot settings and the wallpaper photo on another phone', async () => {
  const { text, missing } = await createBackupText('')
  assert.deepEqual(missing, [])
  assert.ok(!text.includes('Likes tea') && !text.includes('Sam'))
  newPhone()
  const result = await importBackup(text)
  assert.equal(result.failedCount, 0)
  assert.equal(phone.copilot.opacity, 70)
  assert.equal(phone.copilot.pillSize, 'LARGE')
  assert.equal(store.get('wallpaper'), 'CUSTOM')
  assert.equal(store.get('custom_wallpaper'), 'https://localhost/__iris_wallpaper__?t=2')
  assert.equal(Buffer.from(phone.photo.split(',')[1], 'base64').length, 1500000)
})

test('name and bio travel only in an encrypted backup', async () => {
  const { text } = await createBackupText('secret123')
  newPhone()
  assert.equal((await importBackup(text)).needsPassword, true)
  assert.equal((await importBackup(text, { password: 'secret123' })).success, true)
  assert.equal(phone.copilot.userName, 'Sam')
  assert.equal(phone.copilot.userBio, 'Likes tea')
  assert.ok(phone.photo)
})

test('automatic sending is never turned on or off by a backup', async () => {
  const bundle = JSON.parse((await createBackupText('')).text)
  assert.ok(!('autoReplies' in bundle.extras.copilot))
  bundle.extras.copilot.autoReplies = true
  newPhone()
  await importBackup(JSON.stringify(bundle))
  assert.equal(phone.copilot.autoReplies, false)
})

test('only changed Copilot settings are written', async () => {
  const { text } = await createBackupText('')
  await importBackup(text)
  assert.deepEqual(phone.updates, [])
})

test('what could not be saved is named', async () => {
  phone.readable = false
  globalThis.fetch = async () => ({ ok: false })
  const { text, missing } = await createBackupText('')
  assert.deepEqual(missing, ['Copilot settings', 'wallpaper photo'])
  newPhone()
  store.set('wallpaper', 'NEBULA')
  assert.equal((await importBackup(text)).success, true)
  assert.equal(store.get('wallpaper'), 'NEBULA')
})

test('older backups without these parts still restore', async () => {
  newPhone()
  const result = await importBackup(JSON.stringify({ version: 1, localStorage: { theme_color: 'red' } }))
  assert.equal(result.success, true)
  assert.equal(result.failedCount, 0)
  assert.equal(store.get('theme_color'), 'red')
})

test('broken values are refused', () => {
  assert.deepEqual(pickCopilotSettings({ opacity: 900, enabled: 'yes', pillSize: '<b>', timeoutSec: 3 }), { timeoutSec: 3 })
  assert.equal(isPhoto('https://example.com/a.jpg'), false)
  assert.equal(isPhoto('data:image/svg+xml;base64,AAAA'), false)
})
