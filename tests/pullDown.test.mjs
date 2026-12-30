import test from 'node:test'
import assert from 'node:assert/strict'
import { pullProgress, pullTarget } from '../src/utils/pullDown.js'
import { animateSpring, rubberBandDamp, SPRING_PRESETS } from '../src/utils/springPhysics.js'

test('the folder follows the finger exactly and stretches only past its end', () => {
  assert.equal(pullProgress(0, 50, 200), 0.25)
  assert.equal(pullProgress(1, -50, 200), 0.75)
  assert.equal(pullProgress(0, -30, 200), 0)
  const stretched = pullProgress(1, 300, 200, (over) => rubberBandDamp(over, 60))
  assert.ok(stretched > 1 && (stretched - 1) * 200 < 60)
})

test('a short pull or a flick is enough, a small slip is not', () => {
  assert.equal(pullTarget(false, 0.3, 0), true)
  assert.equal(pullTarget(false, 0.1, 0), false)
  assert.equal(pullTarget(false, 0.1, 900), true)
  assert.equal(pullTarget(true, 0.7, 0), false)
  assert.equal(pullTarget(true, 0.9, 0), true)
  assert.equal(pullTarget(true, 0.95, -900), false)
})

test('opening springs past the end once and settles', () => {
  let queue = []
  globalThis.requestAnimationFrame = (fn) => queue.push(fn)
  globalThis.cancelAnimationFrame = () => {}
  let top = 0
  let last = null
  let done = false
  animateSpring({ from: 0, to: 1, ...SPRING_PRESETS.liquid, precision: 0.0015, velocityPrecision: 0.03, onUpdate: (p) => { top = Math.max(top, p); last = p }, onComplete: () => { done = true } })
  let ts = 1000
  for (let i = 0; i < 240 && !done; i++) { const run = queue; queue = []; ts += 8.33; run.forEach((fn) => fn(ts)) }
  assert.ok(done && last === 1)
  assert.ok(top > 1.03 && top < 1.15)
})
