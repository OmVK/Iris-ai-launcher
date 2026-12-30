import test from 'node:test'
import assert from 'node:assert/strict'
import { waitForReturn } from '../src/utils/waitForReturn.js'

function fakeDocument() {
  const doc = new EventTarget()
  doc.hidden = false
  doc.show = (visible) => { doc.hidden = !visible; doc.dispatchEvent(new Event('visibilitychange')) }
  globalThis.document = doc
  return doc
}

test('waits until the user comes back from Android settings', async () => {
  const doc = fakeDocument()
  let done = false
  const back = waitForReturn(20).then((left) => { done = true; return left })
  doc.show(false)
  await new Promise(r => setTimeout(r, 50))
  assert.equal(done, false)
  doc.show(true)
  assert.equal(await back, true)
})

test('does not hang when no settings screen opens', async () => {
  fakeDocument()
  assert.equal(await waitForReturn(10), false)
})
