import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}
globalThis.window = new EventTarget()
beforeEach(() => store.clear())

const { loadGestureMap, saveGestureMap, getAssistantGestureSlot, setAssistantGestureSlot, GESTURE_MAP_EVENT } = await import('../src/utils/gestureMap.js')
const { formatClock } = await import('../src/utils/clockFormat.js')
const { pickDockTabs } = await import('../src/utils/dockTabs.js')
const { lockDelayMs, locksOnLeave, shouldLockAfterAway } = await import('../src/utils/lockPolicy.js')
const { applyIconPack, packAppsForStorage, removeIconPack, unpackStoredApps, withCustomIcon, withoutCustomIcon } = await import('../src/utils/appIconOverrides.js')
const { buildResetAppsState, describeAppsReset, mergeInstalledAppsList } = await import('../src/utils/appsMergeUtils.js')
const { pickAccent } = await import('../src/utils/MaterialYou.js')
const { SETTING_KEYS } = await import('../src/utils/settingKeys.js')
const { PERSONAL_DATA_KEYS } = await import('../src/utils/backupMerge.js')
const { pickWebVoice } = await import('../src/utils/webVoice.js')

test('the assistant gesture and the gesture list always share one map', () => {
  let changes = 0
  window.addEventListener(GESTURE_MAP_EVENT, () => changes++)
  saveGestureMap({ ...loadGestureMap(), swipe_left: { action: 'recents' } })
  setAssistantGestureSlot('long_press_empty')
  assert.equal(getAssistantGestureSlot(), 'long_press_empty')
  setAssistantGestureSlot('double_tap')
  assert.equal(loadGestureMap().long_press_empty.action, 'do_nothing')
  setAssistantGestureSlot(null)
  assert.equal(getAssistantGestureSlot(), null)
  assert.equal(loadGestureMap().double_tap.action, 'open_search')
  assert.equal(loadGestureMap().swipe_left.action, 'recents')
  assert.equal(changes, 4)
})

test('clocks follow the 24-hour setting and midnight is never 24:00', () => {
  const evening = new Date(2026, 0, 1, 18, 5)
  assert.match(formatClock(evening), /18/)
  localStorage.setItem('use_24_hour_clock', 'false')
  assert.match(formatClock(evening), /0?6.05/)
  assert.doesNotMatch(formatClock(new Date(2026, 0, 1, 0, 5), { use24: true }), /24/)
})

test('a smaller dock keeps Home, IRIS AI and Settings', () => {
  const tabs = ['home', 'widgets', 'assistant', 'iris_tools', 'settings'].map(id => ({ id }))
  const ids = (n) => pickDockTabs(tabs, n).map(t => t.id)
  assert.deepEqual(ids(5), ['home', 'widgets', 'assistant', 'iris_tools', 'settings'])
  assert.deepEqual(ids(4), ['home', 'widgets', 'assistant', 'settings'])
  assert.deepEqual(ids(3), ['home', 'assistant', 'settings'])
})

test('time away counts toward the lock timeout', () => {
  const five = { vaultMs: 0, label: '5 minutes' }
  assert.equal(shouldLockAfterAway(five, 299000), false)
  assert.equal(shouldLockAfterAway(five, 300000), true)
  assert.equal(locksOnLeave({ vaultMs: 0, label: 'Immediate' }), true)
  assert.equal(locksOnLeave({ vaultMs: 0, label: 'something unknown' }), true)
  assert.equal(locksOnLeave({ vaultMs: 0, label: 'Screen off' }), false)
  assert.equal(shouldLockAfterAway({ vaultMs: 60000, label: 'Screen off' }, 60000), true)
  assert.equal(lockDelayMs({ vaultMs: 60000, label: '5 minutes' }), 60000)
  assert.equal(lockDelayMs({ vaultMs: 0, label: 'Screen off' }), null)
})

test('custom icons survive an app list reload and can be undone', () => {
  const native = { packageId: 'a.b', rawPackageId: 'a.b', label: 'A', icon: 'https://localhost/__iris_icon__/a.b' }
  const picked = withCustomIcon({ ...native, isHome: true }, 'bolt')
  const { apps } = mergeInstalledAppsList([picked], [native])
  assert.equal(apps[0].icon, 'bolt')
  assert.equal(apps[0].isHome, true)
  assert.equal(withoutCustomIcon(withCustomIcon(apps[0], 'chat'), true).icon, native.icon)
})

test('an icon pack leaves hand-picked icons alone and removing it keeps Home', () => {
  const apps = [
    { packageId: 'a.b', icon: 'x', isHome: true },
    { packageId: 'a.b__u95', rawPackageId: 'a.b', icon: 'x2' },
    withCustomIcon({ packageId: 'c.d', icon: 'y' }, 'bolt'),
  ]
  const { apps: packed, matched } = applyIconPack(apps, { 'a.b': 'P', 'c.d': 'Q' })
  assert.equal(matched, 2)
  assert.deepEqual(packed.map(a => a.icon), ['P', 'P', 'bolt'])
  const restored = removeIconPack(packed)
  assert.deepEqual(restored.map(a => a.icon), ['x', 'x2', 'bolt'])
  assert.equal(restored[0].isHome, true)
})

test('wallpaper color ignores grey and stays readable', () => {
  const palette = pickAccent({ '96,96,96': 500, '0,32,96': 40 })
  const [r, g, b] = palette.primaryRgb.split(', ').map(Number)
  assert.ok(b > r && b > g)
  assert.ok((Math.max(r, g, b) + Math.min(r, g, b)) / 2 > 130)
  assert.equal(pickAccent({ '96,96,96': 500 }), null)
})

test('male voice profiles do not pick a female voice', () => {
  const voices = [
    { name: 'Google UK English Female', lang: 'en-GB' },
    { name: 'Google UK English Male', lang: 'en-GB' },
    { name: 'Google US English', lang: 'en-US' },
  ]
  assert.equal(pickWebVoice(voices, 'british_male').name, 'Google UK English Male')
  assert.equal(pickWebVoice(voices, 'british_female').name, 'Google UK English Female')
  assert.equal(pickWebVoice(voices, 'natural_female').name, 'Google US English')
  assert.equal(pickWebVoice([], 'narrator'), null)
})

test('custom icons are stored once and come back on load', () => {
  const apps = [withCustomIcon({ packageId: 'a', icon: 'x' }, 'PICTURE'), { packageId: 'b', icon: 'y' }]
  const raw = packAppsForStorage(apps)
  assert.equal(raw.split('PICTURE').length - 1, 1)
  assert.deepEqual(unpackStoredApps(raw), apps)
})

test('resetting apps restores original icons and says what changed', () => {
  const [app] = buildResetAppsState([withCustomIcon({ packageId: 'a', icon: 'x', isHome: true }, 'bolt')])
  assert.equal(app.icon, 'x')
  assert.equal(app.customIcon, undefined)
  assert.equal(app.isHome, false)
  assert.equal(describeAppsReset({ home: 12, folders: 1, hidden: 0, icons: 2 }), 'Done. Reset 12 home apps, 1 home folder, 2 custom icons.')
  assert.match(describeAppsReset({ home: 0, folders: 0, hidden: 0, icons: 0 }), /Nothing to reset/)
})

test('factory reset never lists personal data, locked apps or keys', () => {
  const kept = [
    ...PERSONAL_DATA_KEYS, 'iris_virtual_fs', 'iris_quick_notes', 'iris_rolling_conversation_v1', 'iris_custom_macros',
    'iris_assistant_active_session', 'iris_notification_history', 'iris_notif_archive_v1', 'iris_task_reminder_ids',
    'iris_locked_apps', 'iris_hidden_apps', 'iris_custom_folders', 'home_screen_folders', 'installed_apps',
    'iris_active_widgets', 'iris_custom_widgets', 'theme_presets', 'custom_wallpaper', 'iris_setup_complete',
  ]
  assert.deepEqual(kept.filter(key => SETTING_KEYS.includes(key)), [])
  assert.deepEqual(SETTING_KEYS.filter(key => /api_key|^ks_|^iris_enc_|pin/.test(key)), [])
  assert.equal(new Set(SETTING_KEYS).size, SETTING_KEYS.length)
})
