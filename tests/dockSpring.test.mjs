import test from 'node:test'
import assert from 'node:assert/strict'
import { dockPath, dockStyles, pickUpDock, playDock } from '../src/utils/dockSpring.js'

const full = { width: 360, height: 68, compact: 32 }
const state = (extra) => ({ w: 360, h: 68, r: 34, sx: 1, sy: 1, ty: 0, vw: 0, vh: 0, vr: 0, vsx: 0, vsy: 0, vty: 0, targetW: 360, targetH: 68, targetR: 34, ...extra })
const element = () => {
  const el = { style: {}, runs: [] }
  el.animate = (frames, timing) => {
    const run = { frames, timing, currentTime: 0, cancelled: false, cancel() { this.cancelled = true } }
    el.runs.push(run)
    return run
  }
  return el
}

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
  pill.runs[0].currentTime = 50
  pickUpDock(s)
  assert.ok(s.ty < -1)
  const at = s.ty
  playDock(s, { pill }, full)
  assert.equal(pill.runs[0].cancelled, true)
  assert.match(pill.runs[1].frames[0].transform, new RegExp(`translate3d\\(0, ${at.toFixed(2)}px`))
})
