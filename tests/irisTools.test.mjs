import test from 'node:test'
import assert from 'node:assert/strict'
import { isIpAddress, lookupIp } from '../src/utils/ipLookup.js'
import { averageMs, cleanHost, dnsEmptyMessage, dnsStatusLabel, rateWifi, wifiSecurityLabel } from '../src/utils/networkTools.js'
import { assessVault, findPlainApiKeys, rateAppPermissions } from '../src/utils/securityAudit.js'
import { registerOpenPicker, closeOpenPicker } from '../src/utils/openPicker.js'

const reply = (body) => Promise.resolve({ json: async () => body })
const unused = () => assert.fail('no request expected')

test('ip lookup checks the address before sending it', async () => {
  assert.ok(isIpAddress('8.8.8.8') && isIpAddress('2606:4700::1111'))
  assert.ok(!isIpAddress('999.1.1.1') && !isIpAddress('notanip'))
  assert.match((await lookupIp('notanip', unused)).error, /valid IP/)
})

test('ip lookup shows country names and explains private addresses', async () => {
  const { info } = await lookupIp(' 8.8.8.8 ', () => reply({ ip: '8.8.8.8', country: 'US', loc: '1,2' }))
  assert.equal(info.country_name, 'United States')
  assert.equal(info.longitude, '2')
  assert.match((await lookupIp('192.168.1.1', () => reply({ ip: '192.168.1.1', bogon: true }))).error, /private/)
})

test('ip lookup uses the second service when the first fails or is limited', async () => {
  const second = { success: true, ip: '8.8.8.8', country: 'United States', country_code: 'US', connection: { asn: 15169, isp: 'Google LLC' }, timezone: { id: 'UTC' } }
  for (const first of [() => Promise.reject(new TypeError('offline')), () => reply({ error: { title: 'Rate limit hit' } })]) {
    const result = await lookupIp('8.8.8.8', (url) => url.includes('ipinfo.io') ? first() : reply(second))
    assert.equal(result.info.org, 'AS15169 Google LLC')
  }
  assert.match((await lookupIp('', () => Promise.reject(new Error('x')))).error, /connection/)
})

test('host names are cleaned for DNS and ping', () => {
  assert.equal(cleanHost(' https://example.com:8080/path?q=1 '), 'example.com')
  assert.equal(cleanHost('[::1]:80'), '::1')
  assert.equal(cleanHost('2606:4700::1111'), '2606:4700::1111')
  assert.equal(averageMs([10, null, 20]), 15)
  assert.equal(averageMs([null]), null)
})

test('dns results say why nothing was found', () => {
  assert.equal(dnsStatusLabel(3), 'DOMAIN NOT FOUND')
  assert.match(dnsEmptyMessage({ host: 'a.invalid', type: 'A', data: { Status: 3 } }), /does not exist/)
  assert.match(dnsEmptyMessage({ host: 'a.com', type: 'MX', data: { Status: 0 } }), /No MX records/)
})

test('wifi rating never calls an open, unknown or missing network safe', () => {
  const wifi = { isConnected: true, isWifi: true, portsScanned: [] }
  assert.equal(rateWifi({ ...wifi, securityType: 'OPEN' }).tone, 'bad')
  assert.equal(rateWifi({ ...wifi, securityType: 'WEP' }).tone, 'bad')
  assert.equal(rateWifi({ ...wifi, securityType: 'UNKNOWN' }).tone, 'warn')
  assert.equal(rateWifi({ ...wifi, securityType: 'WPA2' }).tone, 'good')
  assert.equal(rateWifi({ ...wifi, securityType: 'WPA3', portsScanned: [{ port: 23, status: 'OPEN' }] }).tone, 'bad')
  assert.equal(rateWifi({ isConnected: false, isWifi: false }).tone, 'none')
  assert.equal(rateWifi({ isConnected: true, isWifi: false }).label, 'NOT ON WI-FI')
  assert.equal(wifiSecurityLabel('UNKNOWN'), 'Not reported')
})

test('apps that could not be read are not called safe', () => {
  assert.equal(rateAppPermissions(undefined).riskLevel, 'UNKNOWN')
  assert.equal(rateAppPermissions([]).riskLevel, 'LOW')
  assert.equal(rateAppPermissions(['accessibility']).riskLevel, 'HIGH')
  assert.equal(rateAppPermissions(['accessibility', 'notifications']).riskLevel, 'CRITICAL')
})

test('security check reports real vault problems only', () => {
  const now = Date.now()
  const clean = { failedUnlocks: [], photoCount: 0, hasPin: true, lockedCount: 2, storageNames: ['iris_keyboard_test', 'ks_gemini_api_key'], posture: { isScreenLockSecure: true }, now }
  assert.deepEqual(assessVault(clean), { threats: [], score: 100 })
  const bad = assessVault({ ...clean, failedUnlocks: [now - 1000, now - 30 * 864e5], photoCount: 2, hasPin: false, posture: { isScreenLockSecure: false } })
  assert.deepEqual(bad.threats.map(t => t.id), ['failed_unlocks', 'intruder_photos', 'no_pin', 'no_screen_lock'])
  assert.match(bad.threats[0].desc, /^1 wrong/)
  assert.deepEqual(findPlainApiKeys(['groq_api_key', 'iris_enc_groq_api_key', 'monkey']), ['groq_api_key'])
})

test('back closes a menu first and then the tool under it', () => {
  const closed = []
  const unregisterTool = registerOpenPicker(() => closed.push('tool'))
  registerOpenPicker(() => closed.push('menu'))
  closeOpenPicker()
  assert.deepEqual(closed, ['menu'])
  closeOpenPicker()
  assert.deepEqual(closed, ['menu', 'tool'])
  unregisterTool()
  assert.equal(closeOpenPicker(), false)
})
