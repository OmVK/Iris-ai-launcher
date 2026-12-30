import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeInstalledAppsList, buildResetAppsState } from '../src/utils/appsMergeUtils.js'

test('mergeInstalledAppsList keeps primary and __u95 clone independent while preserving primary pins', () => {
  const current = [
    { packageId: 'com.whatsapp', label: 'WhatsApp', isHome: true, customLabel: 'WA Main', icon: 'https://localhost/__iris_icon__/com.whatsapp' }
  ]
  const nativeApps = [
    { packageId: 'com.whatsapp', rawPackageId: 'com.whatsapp', userSerial: 0, isClone: false, label: 'WhatsApp', icon: 'https://localhost/__iris_icon__/com.whatsapp' },
    { packageId: 'com.whatsapp__u95', rawPackageId: 'com.whatsapp', userSerial: 95, isClone: true, label: 'WhatsApp (Dual)', icon: 'https://localhost/__iris_icon__/com.whatsapp__u95' }
  ]
  const res = mergeInstalledAppsList(current, nativeApps, new Set())
  assert.equal(res.changed, true)
  assert.equal(res.apps.length, 2)
  assert.equal(res.apps[0].customLabel, 'WA Main')
  assert.equal(res.apps[0].isHome, true)
  assert.equal(res.apps[1].packageId, 'com.whatsapp__u95')
  assert.equal(res.apps[1].isClone, true)
  assert.equal(res.apps[1].isHome, false)
})

test('mergeInstalledAppsList detects no change when clone metadata and pins match identically', () => {
  const apps = [
    { packageId: 'com.whatsapp', rawPackageId: 'com.whatsapp', userSerial: 0, isClone: false, label: 'WhatsApp', isHome: true, customIcon: undefined, customLabel: undefined, icon: 'https://localhost/__iris_icon__/com.whatsapp' },
    { packageId: 'com.whatsapp__u95', rawPackageId: 'com.whatsapp', userSerial: 95, isClone: true, label: 'WhatsApp (Dual)', isHome: false, customIcon: undefined, customLabel: undefined, icon: 'https://localhost/__iris_icon__/com.whatsapp__u95' }
  ]
  const res = mergeInstalledAppsList(apps, apps, new Set())
  assert.equal(res.changed, false)
})

test('buildResetAppsState strips custom overrides and empties home without wiping the app list', () => {
  const current = [
    { packageId: 'com.android.dialer', label: 'Phone', customLabel: 'My Dialer', customIcon: 'data:image/png;base64,xxx', isHome: false, icon: 'old' },
    { packageId: 'com.whatsapp__u95', rawPackageId: 'com.whatsapp', isClone: true, label: 'WhatsApp (Dual)', customLabel: 'Clone WA', isHome: true, icon: 'https://localhost/__iris_icon__/com.whatsapp__u95' }
  ]
  const reset = buildResetAppsState(current, true)
  assert.equal(reset.length, 2)
  assert.equal(reset[0].customLabel, undefined)
  assert.equal(reset[0].customIcon, undefined)
  assert.equal(reset[0].icon, 'https://localhost/__iris_icon__/com.android.dialer')
  assert.ok(reset.every(app => app.isHome === false))
  assert.equal(reset[1].customLabel, undefined)
})

test('a new install starts with an empty home screen and keeps apps the user adds', () => {
  const native = ['com.google.android.dialer', 'com.android.chrome', 'com.android.settings']
    .map(packageId => ({ packageId, rawPackageId: packageId, label: packageId, isHome: false }))
  const first = mergeInstalledAppsList([], native).apps
  assert.equal(first.length, 3)
  assert.ok(first.every(app => app.isHome === false))

  const added = first.map(app => app.packageId === 'com.android.chrome' ? { ...app, isHome: true } : app)
  const later = mergeInstalledAppsList(added, [...native, { packageId: 'com.new.app', label: 'New' }]).apps
  assert.deepEqual(later.filter(app => app.isHome).map(app => app.packageId), ['com.android.chrome'])
})
