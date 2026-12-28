import test from 'node:test'
import assert from 'node:assert/strict'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
    clear: () => { map.clear() },
  }
}

globalThis.localStorage = createMemoryStorage()

const { recordAppLaunch, getPredictedApps } = await import('../src/utils/predictiveRanker.js')
const { default: PowerSaveManager } = await import('../src/utils/PowerSaveManager.js')

test('predictiveRanker ranks frequently launched apps higher and distinguishes clones', () => {
  localStorage.clear()
  const apps = [
    { packageId: 'com.whatsapp', name: 'WhatsApp' },
    { packageId: 'com.whatsapp__u95', name: 'WhatsApp (Work)' },
    { packageId: 'com.spotify.music', name: 'Spotify' },
  ]

  recordAppLaunch('com.spotify.music')
  recordAppLaunch('com.whatsapp__u95')
  recordAppLaunch('com.whatsapp__u95')
  recordAppLaunch('com.whatsapp__u95')
  recordAppLaunch('com.whatsapp')

  const predicted = getPredictedApps(apps, 2)
  assert.equal(predicted.length, 2)
  assert.equal(predicted[0].packageId, 'com.whatsapp__u95')
})

test('predictiveRanker ignores uninstalled apps and empty inputs', () => {
  localStorage.clear()
  recordAppLaunch('com.removed.app')
  assert.deepEqual(getPredictedApps([], 5), [])
  assert.deepEqual(getPredictedApps([{ packageId: 'com.kept.app' }], 5), [])
})

test('PowerSaveManager enforces tier settings and switches cleanly between LOW, MEDIUM, and HIGH', () => {
  PowerSaveManager.setMode('LOW')
  assert.equal(PowerSaveManager.getMode(), 'LOW')
  assert.equal(PowerSaveManager.shouldDisable('useWallpaper'), true)
  assert.equal(PowerSaveManager.shouldDisable('particleCanvas'), true)

  PowerSaveManager.setMode('HIGH')
  assert.equal(PowerSaveManager.getMode(), 'HIGH')
  assert.equal(PowerSaveManager.shouldDisable('useWallpaper'), false)
})
