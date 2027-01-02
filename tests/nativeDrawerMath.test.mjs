import test from 'node:test'
import assert from 'node:assert/strict'
import { alphaOf, barBox, blurOf, cornerOf, drawerSwipes, toArgb } from '../src/utils/nativeDrawerMath.js'

test('colors become Android colors', () => {
  assert.equal(toArgb('rgb(255, 255, 255)'), -1)
  assert.equal(toArgb('rgba(0, 0, 0, 0)'), 0)
  assert.equal(toArgb('rgba(0, 219, 231, 0.5)') >>> 0, 0x8000dbe7)
  assert.equal(toArgb('transparent'), 0)
  assert.equal(alphaOf('rgba(8, 12, 22, 0.4)'), 0.4)
  assert.equal(alphaOf('rgb(8, 12, 22)'), 1)
})

test('only swipes that open the drawer are followed', () => {
  const map = { swipe_up: { action: 'open_drawer' }, swipe_down: { action: 'notifications' }, swipe_left: { action: 'open_drawer' } }
  assert.deepEqual(drawerSwipes(map, { matching: true, pages: 1 }), ['swipe_up', 'swipe_left'])
  assert.deepEqual(drawerSwipes(map, { matching: true, pages: 2 }), ['swipe_up'])
  assert.deepEqual(drawerSwipes(map, { matching: false, pages: 1 }), ['swipe_up'])
  assert.deepEqual(drawerSwipes({}, { matching: true, pages: 1 }), [])
})

test('a squashed dock keeps its shape and glass', () => {
  const box = barBox({ rect: { left: 10, top: 20, right: 110, bottom: 52, height: 32 }, radius: 34, naturalHeight: 68, fill: 'rgba(6, 10, 20, 0.25)' }, 2)
  assert.deepEqual(box, { left: 20, top: 40, right: 220, bottom: 104, radius: 32, clear: 0.75 })
})

test('corner and blur values are read from styles', () => {
  assert.equal(cornerOf('22%', 50), 11)
  assert.equal(cornerOf('16px', 50), 16)
  assert.equal(blurOf('blur(12.5px) saturate(1.4)'), 12.5)
  assert.equal(blurOf('none'), 0)
})
