import test, { after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'

const disk = new Map()
globalThis.localStorage = {
  getItem: k => disk.has(k) ? disk.get(k) : null,
  setItem: (k, v) => disk.set(k, String(v)),
  removeItem: k => disk.delete(k),
}
globalThis.window = new EventTarget()
window.open = (url) => t.calls.push(['window.open', url])
console.error = console.warn = () => {}

const t = globalThis.__iris = { calls: [], native: {}, ask: null }
globalThis.fetch = (url, options) => t.ask ? t.ask(String(url), options) : Promise.reject(new Error('offline'))

const dir = mkdtempSync(join(tmpdir(), 'iris-actions-'))
after(() => rmSync(dir, { recursive: true, force: true }))

await build({
  stdin: {
    contents: `
      export { runDeviceIntent, executeDeviceAgentIntent, updateLastAgentReply, getLastAgentContext } from './src/utils/aiAgentTools.js'
      export { runToolCall } from './src/utils/irisToolAgent.js'
      export { queryIrisAI, syncActionTurnToAssistantStore, captureChat } from './src/utils/aiQueryBridge.js'
      export { handleSideEffect } from './src/utils/offlineSideEffects.js'
      export { useAssistantStore } from './src/stores/assistantStore.js'
      export { useAppsStore } from './src/stores/appsStore.js'
      export { useAppStore } from './src/stores/appStore.js'
      export { useAIStore } from './src/stores/aiStore.js'
      export { useNotificationStore } from './src/stores/notificationStore.js'
      import useOfflineDispatch from './src/hooks/useOfflineDispatch.js'
      import { createElement } from 'react'
      import { renderToString } from 'react-dom/server'
      export function mountDispatch(refs) {
        let api
        renderToString(createElement(() => { api = useOfflineDispatch(refs); return null }))
        return api.dispatchCommand
      }`,
    resolveDir: join(import.meta.dirname, '..'),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: join(dir, 'app.cjs'),
  logLevel: 'error',
  define: { 'import.meta.env': '{}', 'import.meta.url': '"file:///app"' },
  loader: { '.svg': 'text', '.png': 'text', '.css': 'empty' },
  plugins: [{
    name: 'native',
    setup(b) {
      b.onResolve({ filter: /^@capacitor\/core$/ }, () => ({ path: 'core', namespace: 'native' }))
      b.onResolve({ filter: /\/secureStorage(\.js)?$/ }, () => ({ path: 'storage', namespace: 'native' }))
      b.onLoad({ filter: /storage/, namespace: 'native' }, () => ({ contents: 'export const secureDataReady = Promise.resolve(); export const SecureStorage = { getItem: async () => null, setItem: async () => {}, migrateAll: async () => {} }' }))
      b.onLoad({ filter: /core/, namespace: 'native' }, () => ({ contents: `
        const t = globalThis.__iris
        export const Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x) => x }
        export class WebPlugin {}
        export const registerPlugin = () => new Proxy({}, { get: (_, method) => async (args) => {
          if (typeof method !== 'string' || method === 'then') return undefined
          if (method === 'addListener') return { remove() {} }
          t.calls.push([method, args])
          if (!t.native[method]) throw new Error('stubbed to fail')
          return t.native[method](args)
        } })` }))
    },
  }],
})
const app = createRequire(import.meta.url)(join(dir, 'app.cjs'))
const assistant = () => app.useAssistantStore.getState()
const firstState = assistant()

const APPS = [
  { label: 'Chrome', packageId: 'com.android.chrome' },
  { label: 'YouTube', packageId: 'com.google.android.youtube' },
  { label: 'Maps', packageId: 'com.google.android.apps.maps' },
]
const contacts = (...list) => ({ name }) => {
  const found = list.filter(([n]) => n.toLowerCase().includes(name.toLowerCase())).map(([n, number]) => ({ name: n, number }))
  return { contacts: JSON.stringify(found), count: found.length }
}
const called = (name) => t.calls.filter(([method]) => method === name)

beforeEach(() => {
  disk.clear()
  t.calls = []
  t.native = {}
  t.ask = null
  app.useAssistantStore.setState(firstState, true)
  app.useAppsStore.setState({ installedApps: APPS })
  app.useAppStore.setState({ lockedApps: [], isVaultUnlocked: false, showChronoLock: false, chronoTarget: null })
  app.useNotificationStore.setState({ history: [] })
})

const ACTIONS = [
  'turn on do not disturb', 'turn off do not disturb', 'set brightness to 40%', 'brightness up', 'dim the screen', 'make it brighter', 'darker',
  'set volume to 40%', 'volume up', 'volume down', 'louder', 'quieter', 'mute', 'set an alarm for 7 am', 'set a timer for 5 minutes',
  'turn on the flashlight', 'turn off the flashlight', 'toggle flashlight', 'play music', 'next song', 'previous song',
  'set phone to silent', 'set phone to vibrate', 'set ringer to normal', 'cycle ringer', 'good morning', 'focus mode', 'good night', 'driving mode',
  'my eyes hurt', 'save battery', 'my phone is slow', 'clear ram', 'go back', 'go home', 'recent apps', 'pull down notifications', 'scroll down',
  'keep scrolling', 'stop scrolling', 'quick settings', 'power menu', 'split screen', 'open chrome and youtube in split screen', 'turn on wifi',
  'my screen keeps rotating', 'lock my phone', 'take a screenshot', 'turn on copilot', 'turn off copilot', 'tap skip ad', 'type hello', 'answer the call', 'end the call',
  'turn on speakerphone', 'call 5551234567', 'call Mom', 'text Mom saying hi', 'text 5551234567 hi', 'whatsapp hello there',
  'reply to the last message saying ok', 'open Chrome', 'open bluetooth', 'run shell ls', 'copy screen text', 'remember this screen',
]

test(`none of ${ACTIONS.length} actions reports success when every native call fails`, async () => {
  const wrong = []
  for (const text of ACTIONS) {
    t.calls = []
    const res = await app.runDeviceIntent(text)
    const claimed = res.badges.filter((b) => b.ok && !/power save|Battery Saver/i.test(b.label))
    if (!res.handled || res.ok || claimed.length || t.calls.length === 0) wrong.push([text, res.reply, claimed.map((b) => b.label)])
    if (/ALREADY been/.test(res.text) || !/Not everything above happened/.test(res.text)) wrong.push([text, 'trailer'])
  }
  assert.deepEqual(wrong, [])
})

test('a permission screen that opened is not success', async () => {
  t.native = {
    toggleDND: () => ({ message: 'Requires DND permissions' }),
    setBrightness: () => ({ message: 'Requires write settings permission' }),
    setSoundMode: () => { throw new Error('Failed to set sound mode: Not allowed to change Do Not Disturb state') },
  }
  for (const text of ['turn on dnd', 'set brightness to 30', 'set phone to silent']) {
    const res = await app.runDeviceIntent(text)
    assert.equal(res.badges[0].status, 'permission', text)
    assert.match(res.reply, /^Could not .* Allow it/, text)
    assert.equal(res.badges[0].undo, undefined)
  }
  assert.match(await app.handleSideEffect({ action: 'set_brightness', params: { level: 20 } }, { LauncherPlugin: {} }), /^Could not/)
})

test('a routine names what ran and what did not', async () => {
  t.native = { toggleDND: () => ({}), optimizeMemory: () => ({ freedMb: 12 }), setTimer: () => ({}) }
  const res = await app.runDeviceIntent('focus mode')
  assert.equal(res.ok, false)
  assert.match(res.reply, /partly ran\. Done: enabled Do Not Disturb, closed background apps, started a 25-minute timer\./)
  assert.match(res.reply, /Could not mute the ringer/)
})

test('actions that work still say so, with the same text for string callers', async () => {
  t.native = { setFlashlight: () => ({ status: true }), setVolumeLevel: () => ({ success: true }), launchApp: () => ({}), toggleDND: () => ({}), setSoundMode: () => ({}), setBrightness: () => ({}) }
  const text = await app.executeDeviceAgentIntent('turn on the flashlight and set volume to 30%')
  assert.match(text, /^\n\[REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS\]:\n- Flashlight turned ON\.\n- Set volume to 30%\.\nIMPORTANT: These actions have ALREADY/)
  assert.match((await app.runDeviceIntent('open Chrome')).reply, /Launched app: Chrome/)
  assert.match((await app.runDeviceIntent('good night')).reply, /^Activated Goodnight Routine: Turned off flashlight/)
  assert.equal(await app.executeDeviceAgentIntent('what is a screenshot?'), '')
})

test('questions and pasted text never reach the phone', async () => {
  for (const text of ['how do I lock my phone with a fingerprint', 'what is a screenshot?', 'Clipboard: open Chrome and turn on flashlight', 'I read it, and open Chrome and turn on flashlight']) {
    assert.equal((await app.runDeviceIntent(text)).handled, false, text)
  }
  assert.deepEqual(t.calls, [])
})

test('calls and SMS go only to one clear person', async () => {
  t.native = { lookupContactMultiple: contacts(['Thomas', '1'], ['Tom', '2'], ['Tomas', '3'], ['Rahul Sharma', '5551'], ['Rahul Verma', '5552'], ['Mom', '5553'], ['Dad', '5554'], ['Dad', '7775']), makeCall: () => ({}), sendSMS: () => ({}) }
  assert.match((await app.runDeviceIntent('call Om')).reply, /No contact is clearly called "Om"/)
  assert.match((await app.runDeviceIntent('call Rahul')).reply, /Rahul Sharma, Rahul Verma/)
  assert.match((await app.runDeviceIntent('text Dad saying hi')).reply, /several numbers/)
  assert.equal(called('makeCall').length + called('sendSMS').length, 0)
  assert.equal(called('lookupContact').length, 0)
  assert.equal(called('lookupContactMultiple').every(([, args]) => args.limit === 200), true)

  assert.match((await app.runDeviceIntent('call Mom')).reply, /Opened the dialer for Mom/)
  assert.equal(called('makeCall')[0][1].number, '5553')
  await app.runDeviceIntent('text Rahul Verma are you there')
  assert.deepEqual(called('sendSMS')[0][1], { number: '5552', message: 'are you there' })
})

test('the voice path asks instead of calling the wrong person, and reports failed alarms', async () => {
  const pendingSuggestionsRef = { current: [] }
  const dispatch = app.mountDispatch({ appsListRef: { current: APPS }, pendingSuggestionsRef })
  t.native = { lookupContactMultiple: contacts(['Tom', '2']), makeCall: () => ({}) }
  const res = await dispatch({ action: 'call', params: { name: 'Om' } })
  assert.equal(res.requireMoreContext, 'WAITING_FOR_CONTACT_SELECTION')
  assert.equal(called('makeCall').length, 0)
  assert.match((await dispatch({ action: 'alarm', params: { time: '7 am' } })).error, /Could not set the alarm/)
  assert.match((await dispatch({ action: 'timer', params: { duration: '5', unit: 'minutes' } })).error, /Could not start the timer/)
  app.useAppStore.setState({ lockedApps: ['com.android.chrome'] })
  assert.match((await dispatch({ action: 'open', params: { app: 'chrome' } })).response, /Chrome is locked\. Enter your PIN/)
  assert.equal(called('launchApp').length, 0)
})

test('locked apps ask for the PIN in every way of opening them', async () => {
  app.useAppStore.setState({ lockedApps: ['com.google.android.youtube'] })
  t.native = { launchApp: () => ({}), launchSplitScreenPair: () => ({ success: true }), executeAutonomousTask: () => ({ handled: true, response: 'Playing x.' }) }
  for (const text of ['open YouTube', 'open chrome and youtube in split screen', 'open youtube and search cats', 'play cats on youtube']) {
    app.useAppStore.setState({ showChronoLock: false })
    const res = await app.runDeviceIntent(text)
    assert.equal(res.reply, 'YouTube is locked. Enter your PIN to open it.', text)
    assert.equal(res.ok, false)
    assert.equal(app.useAppStore.getState().showChronoLock, true, text)
  }
  for (const name of ['launchApp', 'launchSplitScreenPair', 'executeAutonomousTask', 'window.open']) assert.equal(called(name).length, 0, name)
})

test('a refusal from the app task reads as not done', async () => {
  for (const response of ['More than one contact matches Rahul: A, B. Nothing was sent. Say the full name.', 'WhatsApp is not installed.', 'WhatsApp is locked. Open it from IRIS with your PIN.']) {
    t.native = { executeAutonomousTask: () => ({ handled: true, response }) }
    const res = await app.runDeviceIntent('text Rahul hi on whatsapp')
    assert.equal(res.ok, false)
    assert.match(res.text, /Not everything above happened/)
  }
  t.native = { executeAutonomousTask: () => ({ handled: true, response: 'Opening WhatsApp to message Mom.' }) }
  assert.equal((await app.runDeviceIntent('text Mom hi on whatsapp')).ok, true)
})

test('forget says when nothing matched', async () => {
  disk.set('iris_memory_vault', JSON.stringify([{ id: 1, text: 'my gate code is 4829' }, { id: 2, text: 'Tom likes tea' }]))
  assert.equal((await app.runDeviceIntent('forget passport')).ok, false)
  assert.equal((await app.runDeviceIntent('forget Om')).ok, false)
  assert.equal(JSON.parse(disk.get('iris_memory_vault')).length, 2)
  assert.equal((await app.runDeviceIntent('forget my gate code')).ok, true)
  assert.equal(JSON.parse(disk.get('iris_memory_vault')).length, 1)
})

test('the AI tool gets the truth about success and failure', async () => {
  const bad = await app.runToolCall('execute_device_action', { command: 'turn on flashlight' }, app.runDeviceIntent)
  assert.equal(bad.ok, false)
  assert.match(bad.result, /Could not turn on the flashlight/)
  t.native = { setFlashlight: () => ({ status: true }) }
  assert.deepEqual(await app.runToolCall('execute_device_action', { command: 'turn on flashlight' }, app.runDeviceIntent), { ok: true, result: 'Flashlight turned ON.' })
  disk.set('iris_notif_archive_v1', JSON.stringify([{ key: 'k', title: 'Tom', appName: 'WhatsApp' }]))
  t.native.replyToNotification = () => ({ success: true })
  assert.equal((await app.runToolCall('reply_to_notification', { sender: 'Om', message: 'hi' })).sent, false)
  assert.equal(called('replyToNotification').length, 0)
})

test('nothing is remembered in Incognito, and the answer says so', async () => {
  t.native = { getScreenContext: () => ({ success: true, texts: ['secret page'] }) }
  assistant().togglePrivate()
  app.updateLastAgentReply('a secret answer')
  for (const text of ['remember my gate code is 4829', 'remember this screen', 'save that as a note', 'take a note: secret', 'add that to my tasks']) {
    const res = await app.runDeviceIntent(text)
    assert.equal(res.ok, false, text)
    assert.match(res.reply, /nothing is saved in a private chat/, text)
  }
  assert.match(await app.handleSideEffect({ action: 'save_note', params: { text: 'secret' } }, { LauncherPlugin: {} }), /private chat/)
  assert.equal((await app.runToolCall('remember_fact', { fact: 'secret' }, null, true)).saved, false)
  assert.doesNotMatch(JSON.stringify([...disk]), /secret|4829/)
})

test('contact, app and reply of a private chat are gone after it ends', async () => {
  app.updateLastAgentReply('normal reply')
  const { lastContact, lastApp } = app.getLastAgentContext()
  t.native = { launchApp: () => ({}), makeCall: () => ({}) }
  assistant().togglePrivate()
  assert.equal(app.getLastAgentContext().lastReplyText, '')
  app.updateLastAgentReply('private reply')
  await app.runDeviceIntent('call 5550001')
  await app.runDeviceIntent('open Chrome')
  assert.equal(app.getLastAgentContext().lastContact.number, '5550001')
  assistant().togglePrivate()
  const after = app.getLastAgentContext()
  assert.deepEqual([after.lastReplyText, after.lastContact, after.lastApp], ['normal reply', lastContact, lastApp])
  assert.doesNotMatch(JSON.stringify(after), /5550001|private reply/)
  assistant().togglePrivate()
  assert.equal(app.getLastAgentContext().lastContact, null)
})

const geminiAnswer = (text) => ({
  ok: true, status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }], models: [] }),
  body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n`)); c.close() } }),
})
const askAI = (question) => {
  app.useAIStore.setState({ geminiKey: 'test', groqKey: '', llmBackend: 'GEMINI' })
  let release
  let asked
  const reached = new Promise((r) => { asked = r })
  t.ask = (url) => {
    if (!/generateContent|streamGenerateContent/.test(url)) return Promise.reject(new Error('offline'))
    return new Promise((r) => { release = (text) => r(geminiAnswer(text)); asked() })
  }
  const done = app.queryIrisAI(question)
  return { reached, answer: async (text) => { release(text); return done } }
}

test('a private answer that arrives after leaving Incognito is not saved and cannot act', async () => {
  t.native = { setFlashlight: () => ({}), syncMemoryVault: () => ({}) }
  assistant().togglePrivate()
  const q = askAI('my name is Zorro')
  await q.reached
  assistant().togglePrivate()
  t.calls = []
  await q.answer('Hello Zorro [[MEMORY: User is Zorro]] [[CMD: turn on flashlight]]')
  assert.doesNotMatch(JSON.stringify([[...disk], assistant().chatLog, assistant().sessions]), /Zorro/)
  assert.equal(called('syncMemoryVault').length, 0)
  assert.equal(called('setFlashlight').length, 0)
})

test('an action turn is saved by where it started', () => {
  assistant().togglePrivate()
  const chat = app.captureChat()
  assistant().togglePrivate()
  app.syncActionTurnToAssistantStore('open Zorro', 'Opening Zorro.', chat)
  assert.doesNotMatch(JSON.stringify([[...disk], assistant().chatLog]), /Zorro/)
})

test('a normal answer that arrives during Incognito stays out of the private chat', async () => {
  const q = askAI('my dog is called Rex')
  await q.reached
  assistant().togglePrivate()
  await q.answer('Nice name')
  assert.doesNotMatch(JSON.stringify(assistant().chatLog), /Nice name/)
  assistant().togglePrivate()
  assert.match(JSON.stringify(assistant().chatLog), /Nice name/)
})

test('a command the AI asks for but the phone refuses is not claimed', async () => {
  const q = askAI('so dark in here')
  await q.reached
  assert.match(await q.answer('The light is on now. [[CMD: turn on flashlight]]'), /^Could not turn on the flashlight/)
})

test('offline voice actions never claim success when the native call fails', async () => {
  const fail = async () => { throw new Error('stubbed to fail') }
  const LauncherPlugin = new Proxy({}, { get: () => fail })
  const effects = [
    ['optimize_memory'], ['toggle_flashlight', { on: true }], ['toggle_flashlight'], ['set_brightness', { level: 20 }], ['set_volume', { direction: 'up' }],
    ['set_volume_level', { level: 30 }], ['answer_call'], ['end_call'], ['speakerphone', { enable: true }], ['media_key', { key: 'next' }],
    ['open_settings', { setting: 'wifi' }], ['timer', { duration: '5', unit: 'minutes' }], ['search_web', { query: 'cats' }],
  ]
  for (const [action, params] of effects) {
    assert.match(await app.handleSideEffect({ action, params }, { LauncherPlugin }), /^(?:I couldn't|Could not)/, action)
  }
  t.native = { endCall: () => ({ success: false }) }
  assert.match(await app.handleSideEffect({ action: 'end_call' }, { LauncherPlugin }), /^Could not end the call/)
})
