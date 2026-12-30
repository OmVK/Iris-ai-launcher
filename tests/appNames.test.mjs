import test from 'node:test'
import assert from 'node:assert/strict'
import { appMatchesQuery, withCustomLabel, withoutCustomLabel } from '../src/utils/appNames.js'
import { buildResetAppsState, mergeInstalledAppsList } from '../src/utils/appsMergeUtils.js'

const chat = { packageId: 'com.whatsapp', label: 'WhatsApp', icon: 'chat' }

test('renaming keeps the original name and can be undone', () => {
  const renamed = withCustomLabel(chat, '  My   Chat ')
  assert.equal(renamed.label, 'My Chat')
  assert.equal(renamed.baseLabel, 'WhatsApp')
  assert.equal(withCustomLabel(renamed, 'Other').baseLabel, 'WhatsApp')
  assert.deepEqual(withoutCustomLabel(renamed), chat)
  assert.deepEqual(withCustomLabel(renamed, ''), chat)
  assert.deepEqual(withCustomLabel(renamed, 'WhatsApp'), chat)
})

test('a renamed app is found by either name', () => {
  const renamed = withCustomLabel(chat, 'Family')
  assert.equal(appMatchesQuery(renamed, 'fam'), true)
  assert.equal(appMatchesQuery(renamed, 'whatsapp'), true)
  assert.equal(appMatchesQuery(renamed, 'maps'), false)
})

test('a new app list from Android keeps the custom name and tracks the real one', () => {
  const renamed = withCustomLabel(chat, 'Family')
  const { apps } = mergeInstalledAppsList([renamed], [{ ...chat, label: 'WhatsApp Messenger' }], new Set())
  const merged = apps.find(a => a.packageId === chat.packageId)
  assert.equal(merged.label, 'Family')
  assert.equal(merged.baseLabel, 'WhatsApp Messenger')
  const again = mergeInstalledAppsList(apps, [{ ...chat, label: 'WhatsApp Messenger' }], new Set())
  assert.equal(again.changed, false)
})
