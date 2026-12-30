import test from 'node:test'
import assert from 'node:assert/strict'
import { dragAlong, dragOpens, exitFor, genieQuad, GESTURE_ORIGINS, originSide, quadMatrix, surfaceStyle } from '../src/utils/motionMath.js'

const size = { width: 400, height: 800, travel: 800 }

test('each gesture opens things from the side the finger came from', () => {
  assert.equal(originSide(GESTURE_ORIGINS.swipe_up), 'bottom')
  assert.equal(originSide(GESTURE_ORIGINS.swipe_down), 'top')
  assert.equal(originSide(GESTURE_ORIGINS.swipe_left), 'right')
  assert.equal(originSide(GESTURE_ORIGINS.swipe_right), 'left')
  for (const name of ['double_tap', 'long_press_empty', 'pinch_in']) assert.equal(originSide(GESTURE_ORIGINS[name]), 'center')
})

test('the finger distance is positive only along the gesture', () => {
  assert.equal(dragAlong(GESTURE_ORIGINS.swipe_up, 5, -90), 90)
  assert.equal(dragAlong(GESTURE_ORIGINS.swipe_down, 0, 90), 90)
  assert.equal(dragAlong(GESTURE_ORIGINS.swipe_left, -70, 0), 70)
  assert.equal(dragAlong(GESTURE_ORIGINS.swipe_right, -70, 0), -70)
  assert.equal(dragOpens(60, 0.1), true)
  assert.equal(dragOpens(20, 0.5), true)
  assert.equal(dragOpens(20, 0.1), false)
  assert.equal(dragOpens(200, -0.6), false)
})

test('a page leaves the way the finger moves, otherwise back into its icon', () => {
  const icon = { kind: 'icon', rect: {} }
  assert.equal(exitFor(GESTURE_ORIGINS.swipe_right, icon).x, 1)
  assert.equal(exitFor(null, icon), icon)
  assert.equal(exitFor(null, null).kind, 'zoom')
})

test('the genie starts exactly on the icon and ends exactly on the screen', () => {
  const icon = { left: 40, right: 90, top: 700, bottom: 750 }
  assert.deepEqual(genieQuad(0, icon, 400, 800), [[40, 700], [90, 700], [90, 750], [40, 750]])
  assert.deepEqual(genieQuad(1, icon, 400, 800), [[0, 0], [400, 0], [400, 800], [0, 800]])
  const [tl, tr, br, bl] = genieQuad(0.5, icon, 400, 800)
  assert.ok(tr[0] - tl[0] > br[0] - bl[0])
})

test('the matrix puts every corner where the shape needs it', () => {
  const icon = { left: 300, right: 350, top: 60, bottom: 110 }
  for (const p of [0, 0.2, 0.5, 0.8, 1, 1.04]) {
    const quad = genieQuad(p, icon, 400, 800)
    const m = quadMatrix(quad, 400, 800)
    ;[[0, 0], [400, 0], [400, 800], [0, 800]].forEach(([x, y], i) => {
      const w = m[3] * x + m[7] * y + m[15]
      assert.ok(w > 0)
      assert.ok(Math.abs((m[0] * x + m[4] * y + m[12]) / w - quad[i][0]) < 1e-6)
      assert.ok(Math.abs((m[1] * x + m[5] * y + m[13]) / w - quad[i][1]) < 1e-6)
    })
  }
})

test('sliding follows 1:1 and never bounces far past its place', () => {
  assert.match(surfaceStyle(GESTURE_ORIGINS.swipe_down, 0.5, size).transform, /-400\.00px/)
  const past = surfaceStyle(GESTURE_ORIGINS.swipe_down, 1.3, size).transform.match(/, (-?[\d.]+)px, 0/)[1]
  assert.ok(Number(past) > 0 && Number(past) < 26)
})

test('the prepared spring path matches the moving picture and can be picked up halfway', async () => {
  const { pathAt, springPath, timeToReach } = await import('../src/utils/compositorSpring.js')
  const path = springPath({ from: 0, to: 1, stiffness: 230, damping: 22 })
  assert.equal(path[0].p, 0)
  assert.equal(path.at(-1).p, 1)
  assert.ok(path.length > 30 && path.length < 120)
  const half = pathAt(path, 100)
  assert.ok(half.p > 0.3 && half.p < 0.95 && half.v > 0)
  assert.equal(pathAt(path, 99999).p, 1)
  const back = springPath({ from: half.p, to: 0, velocity: half.v, stiffness: 300, damping: 34 })
  assert.equal(back[0].p, half.p)
  assert.equal(back.at(-1).p, 0)
  assert.ok(timeToReach(path, 0.92) > 80 && timeToReach(path, 0.92) < 300)
})
