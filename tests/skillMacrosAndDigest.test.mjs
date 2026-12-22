import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SKILL_MACROS,
  loadSkillMacros,
  upsertSkillMacro,
  deleteSkillMacro,
  executeSkillMacro
} from '../src/utils/skillMacros.js'
import {
  groupUnreadChatNotifications,
  buildUnreadDigestPrompt
} from '../src/utils/unreadDigestUtils.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  }
}

test('loadSkillMacros seeds 4 default routines and caps persisted macros at 16', () => {
  const store = createMemoryStorage()
  const initial = loadSkillMacros(store)
  assert.equal(initial.length, DEFAULT_SKILL_MACROS.length)
  assert.deepEqual(initial.map(m => m.name), ['Focus', 'Drive', 'Cinema', 'Night'])

  for (let i = 0; i < 20; i++) {
    upsertSkillMacro({ id: `custom_${i}`, name: `Routine ${i}`, steps: { volume: 40 } }, store)
  }
  const capped = loadSkillMacros(store)
  assert.equal(capped.length, 16)

  const afterDel = deleteSkillMacro(capped[0].id, store)
  assert.equal(afterDel.length, 15)
})

test('executeSkillMacro continues executing remaining steps including cloned app launch even when one step fails', async () => {
  const calls = []
  const deps = {
    setDoNotDisturb: async () => { throw new Error('DND policy permission missing') },
    setVolumeLevel: async (lvl) => { calls.push(['volume', lvl]); return true },
    setBrightness: async (lvl) => { calls.push(['brightness', lvl]); return true },
    setFlashlight: async (on) => { calls.push(['flashlight', on]); return true },
    lockVault: async () => { calls.push(['lockVault']) },
    launchApp: async (pkg, label) => { calls.push(['launchApp', pkg, label]); return true }
  }

  const customCloneMacro = {
    id: 'work_focus',
    name: 'Work Clone Focus',
    steps: {
      dnd: true,
      volume: 20,
      brightness: 55,
      lockVault: true,
      launchPackageId: 'com.whatsapp__u95',
      launchAppLabel: 'WhatsApp (Dual)'
    }
  }

  const result = await executeSkillMacro(customCloneMacro, deps)
  assert.equal(result.ok, true)
  assert.equal(result.failedSteps, 1)
  assert.equal(result.executedSteps, 4)
  assert.deepEqual(calls, [
    ['volume', 20],
    ['brightness', 55],
    ['lockVault'],
    ['launchApp', 'com.whatsapp__u95', 'WhatsApp (Dual)']
  ])
})

test('groupUnreadChatNotifications filters messaging apps including clones, groups by sender, and caps at 25 messages', () => {
  const history = [
    { id: '1', key: 'k_rahul_2', packageName: 'com.whatsapp__u95', appName: 'WhatsApp (Dual)', title: 'Rahul', text: 'Are we pushing v6.9 tonight?', canReply: true },
    { id: '2', key: 'k_rahul_1', packageName: 'com.whatsapp__u95', appName: 'WhatsApp (Dual)', title: 'Rahul', text: 'Hey ping me', canReply: true },
    { id: '3', key: 'k_sys', packageName: 'com.android.vending', appName: 'Play Store', title: '3 apps updated', text: 'Updates complete', canReply: false },
    { id: '4', key: 'k_sara', packageName: 'org.telegram.messenger', appName: 'Telegram', title: 'Sara', text: 'Sent the design specs', canReply: true }
  ]

  const grouped = groupUnreadChatNotifications(history, 25)
  assert.equal(grouped.totalMessages, 3)
  assert.equal(grouped.senders.length, 2)
  assert.equal(grouped.senders[0].sender, 'Rahul')
  assert.equal(grouped.senders[0].replyKey, 'k_rahul_2')
  assert.equal(grouped.senders[0].messages.length, 2)

  const prompt = buildUnreadDigestPrompt(grouped)
  assert.ok(prompt.includes('Rahul'))
  assert.ok(prompt.includes('Sara'))
  assert.ok(!prompt.includes('Play Store'))
})
