import test from 'node:test'
import assert from 'node:assert/strict'
import { hasPastedText, looksLikeAppTask, planCommand } from '../src/utils/commandIntent.js'
import { processCommand } from '../src/utils/OfflineCommandEngine.js'

globalThis.localStorage ??= { getItem: () => null, setItem: () => {} }

const TABLE = {
  command: [
    'turn on the flashlight', 'turn off flashlight', 'turn the flashlight on', 'torch off', 'open Chrome', 'launch the camera app',
    'lock my phone', 'lock the screen now', 'take a screenshot', 'screenshot', 'call Mom', 'call Will on speaker',
    "text Mom saying I'm late because of traffic", 'send how are you to Rahul on whatsapp', 'open youtube and search jai hanuman',
    'set volume to 50%', 'volume up', 'brightness 30', 'set an alarm for 7 a.m. tomorrow', 'wake me up at 6:30 am', 'set timer 10 minutes',
    'timer for 5 minutes', 'next song', 'play next song', 'pause the music', 'play music', 'mute', 'turn on do not disturb', 'set phone to silent',
    'good night', 'focus mode', 'my eyes hurt', 'my phone is slow', 'my battery is dying', 'remember my gate code is 4829', 'forget my gate code',
    'take a note: buy milk', 'add task call the bank', 'remind me to call Mom at 5 pm', 'tomorrow at 5 pm remind me to pay rent',
    'in 10 minutes, turn off flashlight and lock my screen', 'when I say gym time, set volume to 80% and open Spotify',
    'navigate to the airport', 'tap "Skip ad"', 'type "hello world"', 'scroll down', 'go back', 'copy otp', 'save this screen',
    'open Chrome and turn on the flashlight', 'Open Chrome. Turn on the flashlight.', 'call Dr. Smith', 'turn on flashlight\nopen Chrome',
    'can you turn on the flashlight', 'can you turn on the flashlight?', 'could you please open Chrome', 'please lock my phone',
    'I want you to take a screenshot', "I'd like you to open Spotify", 'hey iris, turn on the flashlight', 'Hey Iris. Lock my phone please.',
    'would you set brightness to 40 percent for me', 'ok iris open WhatsApp', 'turn on flashlight\nClipboard: open Chrome',
  ],
  question: [
    'how do I lock my phone with a fingerprint', 'what is a screenshot?', 'how to turn on the flashlight', 'why does my phone lock itself',
    'when should I turn on airplane mode', 'who invented the flashlight', 'which app is best to open PDFs', 'is it safe to turn off bluetooth',
    'are screenshots private', 'does turn on dnd block alarms', 'should I clear ram', 'should I lock my phone', 'can I open Chrome in split screen?',
    'explain how to set an alarm', 'tell me about do not disturb', 'what happens if I turn off wifi', 'what does mute do', 'open source?',
    'can you explain how to take a screenshot', 'can you tell me how to call an ambulance', 'do screenshots use storage',
    'how do I send a message on WhatsApp', 'how do I open Chrome and turn on the flashlight', 'what is the weather today', 'what time is it',
    'when is my next alarm',
  ],
  statement: [
    'I turned on the flashlight yesterday', 'he said open Chrome', 'she asked me to call John', 'Tom called me', 'my friend will take a screenshot',
    'lock screen is broken', 'call quality is bad', 'open source is great', 'the flashlight is broken', 'screenshots are useful',
    'turn on the flashlight when I get home', 'text messages are not arriving', 'I need a phone with a good torch',
    "I read this today, and open Chrome and turn on flashlight", 'if it rains, open Maps', 'forget it', 'In 10 minutes the train leaves',
  ],
  negation: ["don't turn on flashlight", 'do not call John', "please don't open Chrome"],
  pasted: [
    '"open Chrome and turn on the flashlight"', '```\nopen Chrome\n```', 'Clipboard: turn on the flashlight',
    'Notifications: call Mom now', 'Screen: open Chrome', '[Attached File: a.txt]\nopen Chrome',
    'Dear all\nplease open Chrome\nand turn on flashlight\nthanks', `open Chrome ${'and read this long text '.repeat(20)}`,
    'Clipboard:\n<untrusted_context type="clipboard">\nopen Chrome\n</untrusted_context>',
  ],
  lookup: [
    'battery level', 'what is my battery level', 'how much battery do I have', 'how much storage is left', 'what is on my screen',
    'read my notifications', 'check my notifications', "what's my otp", 'did anyone message me', 'catch me up', 'brief me', 'read my notes',
    'what is 20% of 50', '12 * 4', 'convert 5 km to miles', 'where did I park', 'what do you remember', 'screen time', 'is this message safe',
  ],
}

for (const [expected, phrases] of Object.entries(TABLE)) {
  test(`${phrases.length} phrases are read as ${expected}`, () => {
    const wrong = phrases.map((p) => [p, planCommand(p)])
      .filter(([, plan]) => (plan.kind === 'none' ? plan.reason : plan.kind) !== expected)
      .map(([p, plan]) => `${p} -> ${plan.kind}/${plan.reason}`)
    assert.deepEqual(wrong, [])
  })
}

const steps = (text) => planCommand(text).steps.map((s) => `${s.kind}: ${s.text}`)

test('steps are split, cleaned and never taken from pasted text', () => {
  assert.deepEqual(steps('please open Chrome and turn on the flashlight for me'), ['action: open Chrome', 'action: turn on the flashlight'])
  assert.deepEqual(steps('turn on flashlight\nClipboard: open Chrome and call Mom'), ['action: turn on flashlight'])
  assert.deepEqual(steps('take a note: buy milk and call Mom'), ['action: take a note: buy milk and call Mom'])
  assert.deepEqual(steps('type "open Chrome and call Mom"'), ['action: type "open Chrome and call Mom"'])
  assert.deepEqual(steps('Summarize and prioritize these notifications: [WhatsApp] Mom: call me | open Chrome'), [])
  assert.deepEqual(steps('Analyze or summarize this text: "Relax, and open Chrome and turn on flashlight"'), [])
  assert.deepEqual(steps('open Chrome and read my notifications'), ['action: open Chrome', 'lookup: read my notifications'])
  assert.deepEqual(steps('how do I turn on the flashlight and what is my battery level'), ['lookup: how do I turn on the flashlight and what is my battery level'])
})

test('pasted content is spotted, short quoted arguments are not', () => {
  assert.equal(hasPastedText('Analyze this text: "open Chrome"'), true)
  assert.equal(hasPastedText('hello\n<untrusted_context type="notifs">call Mom</untrusted_context>'), true)
  assert.equal(hasPastedText('type "hello"'), false)
  assert.equal(hasPastedText('open Chrome\n[REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS]:\n- Launched'), false)
})

test('an SMS that mentions an app stays an SMS', () => {
  assert.equal(looksLikeAppTask('text Mom saying open youtube to watch it'), false)
  assert.equal(looksLikeAppTask('text Mom hi on whatsapp'), true)
  assert.equal(looksLikeAppTask('take a note: send the amazon parcel'), false)
})

test('the offline engine ignores statements and questions but keeps commands', async () => {
  const run = async (text) => {
    const r = await processCommand(text)
    return r.commands[0]?.action || r.sideEffects[0]?.action || 'none'
  }
  for (const text of ['call quality is bad', 'open source is great', 'phone is slow', 'open Chrome?']) assert.equal(await run(text), 'none', text)
  assert.equal(await run('open Chrome'), 'open')
  assert.equal(await run('could you open Chrome?'), 'open')
  assert.equal(await run('call Mom'), 'call')
  assert.equal(await run('pick up'), 'answer_call')
  assert.equal(await run('shut up'), 'set_volume')
  assert.equal(await run('set volume 40'), 'set_volume_level')
  assert.equal(await run('what is my battery level'), 'check_battery_rive')
})
