import test from 'node:test'
import assert from 'node:assert/strict'
import { accentHex, themedIconSrc } from '../src/utils/themeAccent.js'

const native = 'https://localhost/__iris_icon__/com.whatsapp__u10'

test('only the themed style asks Android for a coloured symbol', () => {
  assert.equal(themedIconSrc(native, 'THEMED', '00dbe7'), `${native}?tint=00dbe7`)
  assert.equal(themedIconSrc(native, 'DEFAULT', '00dbe7'), native)
  assert.equal(themedIconSrc(`${native}?v=abc1`, 'THEMED', '00dbe7'), `${native}?v=abc1&tint=00dbe7`)
})

test('icons the user chose and icon names stay untouched', () => {
  for (const icon of ['data:image/png;base64,AA', 'photo_camera', '', undefined]) assert.equal(themedIconSrc(icon, 'THEMED', '00dbe7'), icon)
})

test('the symbol colour follows the theme and wallpaper colours', () => {
  assert.equal(accentHex('cyan'), '00dbe7')
  assert.equal(accentHex('pink', { primaryRgb: '18, 52, 86' }), '123456')
  assert.equal(accentHex('unknown', { primaryRgb: 'broken' }), '00dbe7')
})
