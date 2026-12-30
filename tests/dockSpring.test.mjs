import test from 'node:test'
import assert from 'node:assert/strict'
import { dockPath, dockStyles, pickUpDock, playDock } from '../src/utils/dockSpring.js'

const full = { width: 360, height: 68, compact: 32 }
const state = (extra) => ({ w: 360, h: 68, r: 34, sx: 1, sy: 1, ty: 0, vw: 0, vh: 0, vr: 0, vsx: 0, vsy: 0, vty: 0, targetW: 360, targetH: 68, targetR: 34, ...extra })
let queue = new Map()
let nextId = 0
globalThis.requestAnimationFrame = (cb) => { queue.set(++nextId, cb); return nextId }
globalThis.cancelAnimationFrame = (id) => queue.delete(id)
let clock = 0
const runFrames = (count) => {
  for (let i = 0; i < count; i++) {
    const due = [...queue.values()]
    queue = new Map()
    clock += 11
    due.forEach(cb => cb(clock))
  }
}
const element = () => ({ style: {}, animate: () => { throw new Error('animate was used') } })

test('a tab bounce moves and comes back to rest', () => {
  const path = dockPath(state({ vsx: 0.92, vsy: -0.78, vty: -48 }))
  assert.ok(path.some(s => s.ty < -1))
  assert.ok(path.length < 180, `${path.length} samples`)
  assert.equal(dockStyles(path.at(-1), full).pill.transform, 'translate3d(0, 0.00px, 0) scale3d(1.0000, 1.0000, 1)')
})

test('the dock shrinks to its small shape and swaps its content', () => {
  const end = dockStyles(dockPath(state({ targetW: 180, targetH: 32, targetR: 20 })).at(-1), full)
  assert.equal(end.pill.transform, 'translate3d(0, 0.00px, 0) scale3d(0.5000, 0.4706, 1)')
  assert.equal(end.compact.opacity, '1.000')
  assert.equal(end.expanded.opacity, '0.000')
})

test('a new bounce continues from where the last one is', () => {
  const s = state({ vty: -48 })
  const pill = element()
  playDock(s, { pill }, full)
  assert.equal(s.ty, 0)
  runFrames(5)
  const shown = pill.style.transform
  pickUpDock(s)
  assert.ok(s.ty < -1)
  playDock(s, { pill }, full)
  assert.equal(pill.style.transform, shown)
  assert.equal(queue.size, 1)
})

test('the dock stops asking for frames once it is at rest', () => {
  const s = state({ vty: -48 })
  const pill = element()
  playDock(s, { pill }, full)
  runFrames(400)
  assert.equal(queue.size, 0)
  assert.equal(s.run, null)
  assert.equal(pill.style.transform, 'translate3d(0, 0.00px, 0) scale3d(1.0000, 1.0000, 1)')
})
