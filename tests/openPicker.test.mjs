import test from 'node:test'
import assert from 'node:assert/strict'
import { registerOpenPicker, closeOpenPicker } from '../src/utils/openPicker.js'

test('back closes an open picker once and then falls through', () => {
  let closed = 0
  registerOpenPicker(() => { closed += 1 })
  assert.equal(closeOpenPicker(), true)
  assert.equal(closeOpenPicker(), false)
  assert.equal(closed, 1)
})

test('a picker that already closed is no longer handled by back', () => {
  const unregister = registerOpenPicker(() => assert.fail('should not be called'))
  unregister()
  assert.equal(closeOpenPicker(), false)
})
