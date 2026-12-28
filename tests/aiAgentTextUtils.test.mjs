import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseAlarmTime,
  normalizeSpokenNumbers,
  findBestInstalledApp,
  splitIntoSequentialSteps,
} from '../src/utils/aiAgentTextUtils.js'

test('parseAlarmTime handles 12h, 24h, compact digits, and invalid strings', () => {
  assert.deepEqual(parseAlarmTime('7:30 am'), { hour: 7, min: 30 })
  assert.deepEqual(parseAlarmTime('7:30 pm'), { hour: 19, min: 30 })
  assert.deepEqual(parseAlarmTime('12 am'), { hour: 0, min: 0 })
  assert.deepEqual(parseAlarmTime('630'), { hour: 6, min: 30 })
  assert.deepEqual(parseAlarmTime('1430'), { hour: 14, min: 30 })
  assert.equal(parseAlarmTime('not a time'), null)
  assert.equal(parseAlarmTime('25:99'), null)
})

test('normalizeSpokenNumbers converts spoken percentages and durations', () => {
  assert.equal(normalizeSpokenNumbers('set brightness to fifty percent'), 'set brightness to 50 percent')
  assert.equal(normalizeSpokenNumbers('full percent volume'), '100% volume')
  assert.equal(normalizeSpokenNumbers('wait five seconds'), 'wait 5 seconds')
  assert.equal(normalizeSpokenNumbers('set brightness to twenty five percent'), 'set brightness to 25 percent')
})

test('findBestInstalledApp matches exact, prefix, substring, and typo queries', () => {
  const apps = [
    { label: 'WhatsApp', packageId: 'com.whatsapp' },
    { label: 'Spotify', packageId: 'com.spotify.music' },
    { label: 'Calculator', packageId: 'com.android.calculator2' },
  ]
  assert.equal(findBestInstalledApp('spotify', apps)?.packageId, 'com.spotify.music')
  assert.equal(findBestInstalledApp('whats', apps)?.packageId, 'com.whatsapp')
  assert.equal(findBestInstalledApp('spotfy', apps)?.packageId, 'com.spotify.music')
  assert.equal(findBestInstalledApp('zzzzzz', apps), null)
})

test('splitIntoSequentialSteps splits chained commands while preserving split-screen prompts', () => {
  assert.deepEqual(
    splitIntoSequentialSteps('turn on flashlight and then open spotify'),
    ['turn on flashlight', 'open spotify']
  )
  assert.deepEqual(
    splitIntoSequentialSteps('open chrome and youtube in split screen'),
    ['open chrome and youtube in split screen']
  )
})
