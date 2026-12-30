import test from 'node:test'
import assert from 'node:assert/strict'
import { buildWifiQrContent, createQrPath } from '../src/utils/qrCode.js'
import { processCommand } from '../src/utils/OfflineCommandEngine.js'

test('wifi content escapes special characters and handles open networks', () => {
  assert.equal(buildWifiQrContent('Home', 'secret'), 'WIFI:S:Home;T:WPA;P:secret;;')
  assert.equal(buildWifiQrContent('A;B', 'p:a,s"s\\1'), 'WIFI:S:A\\;B;T:WPA;P:p\\:a\\,s\\"s\\\\1;;')
  assert.equal(buildWifiQrContent('Cafe', ''), 'WIFI:S:Cafe;T:nopass;;')
})

test('qr path is drawn locally and reports text that is too long', () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = () => { throw new Error('network used') }
  try {
    const qr = createQrPath('IRIS')
    assert.equal(qr.size, 23)
    assert.match(qr.path, /^M1 1h7v1h-7z/)
    assert.equal(createQrPath('x'.repeat(3000)), null)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('timer works with and without "for" and keeps the right unit', async () => {
  const cases = {
    'set timer 5 minutes': ['5', 'minutes'],
    'set timer for 5 minutes': ['5', 'minutes'],
    'set a timer for 10 mins': ['10', 'minutes'],
    'start timer 30 secs': ['30', 'seconds'],
    'timer 1 hour': ['1', 'hour'],
    'Set timer 2 hrs.': ['2', 'hours'],
  }
  for (const [text, [duration, unit]] of Object.entries(cases)) {
    const { sideEffects } = await processCommand(text)
    assert.deepEqual(sideEffects, [{ action: 'timer', params: { duration, unit } }], text)
  }
})

test('alarm works with and without "for"', async () => {
  for (const text of ['set alarm 07:30', 'set alarm for 07:30', 'set an alarm at 07:30']) {
    const { commands } = await processCommand(text)
    assert.deepEqual(commands, [{ action: 'alarm', params: { time: '07:30' } }], text)
  }
  const { commands } = await processCommand('alarm clock settings')
  assert.deepEqual(commands, [])
})
