import test from 'node:test'
import assert from 'node:assert/strict'

let queue = []
let clock = 0
globalThis.requestAnimationFrame = (cb) => { queue.push({ cb, id: queue.length + 1 }); return queue.length }
globalThis.cancelAnimationFrame = () => {}
const runFrames = (count) => {
  for (let i = 0; i < count; i++) {
    const current = queue
    queue = []
    clock += 16
    current.forEach(({ cb }) => cb(clock))
  }
}
const element = () => {
  const shield = { style: {} }
  return { style: {}, dataset: {}, shield, querySelector: () => shield }
}
const { settleDrawerSheet, positionDrawerSheet, stopDrawerMotion, isDrawerSettling, isDrawerMoving, abandonDrawerOpening, HOME_UNSEEN } = await import('../src/utils/drawerSheet.js')

test('a released drawer always comes to rest fully open or fully closed', () => {
  for (const open of [true, false]) {
    const sheet = element()
    const main = element()
    positionDrawerSheet(sheet, main, 605, 850)
    settleDrawerSheet(sheet, main, { open, from: 605, velocity: open ? -900 : 300, vh: 850 })
    runFrames(300)
    assert.equal(sheet.style.transform, open ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)')
    assert.equal(sheet.shield.style.pointerEvents, open ? 'none' : 'auto')
    assert.equal(main.style.opacity, open ? HOME_UNSEEN : '1')
    assert.equal(main.style.transform, '')
  }
})

test('a new drawer movement replaces the one in progress', () => {
  const sheet = element()
  const main = element()
  settleDrawerSheet(sheet, main, { open: false, from: 0, velocity: 420, vh: 850 })
  runFrames(4)
  settleDrawerSheet(sheet, main, { open: true, from: 300, vh: 850 })
  runFrames(300)
  assert.equal(sheet.dataset.drawerOpen, 'true')
  assert.equal(sheet.style.transform, 'translate3d(0, 0, 0)')
  stopDrawerMotion()
})

test('the drawer reports when it is settling so other code leaves it alone', () => {
  const sheet = element()
  const main = element()
  assert.equal(isDrawerSettling(), false)
  settleDrawerSheet(sheet, main, { open: true, from: 400, vh: 850 })
  runFrames(2)
  assert.equal(isDrawerSettling(), true)
  assert.equal(isDrawerMoving(), true)
  runFrames(300)
  assert.equal(isDrawerSettling(), false)
  settleDrawerSheet(sheet, main, { open: false, from: 0, vh: 850 })
  stopDrawerMotion()
  assert.equal(isDrawerSettling(), false)
})

test('the drawer position is relative to its own height so page zoom cannot leave it short', () => {
  const sheet = { ...element(), offsetHeight: 1000 }
  positionDrawerSheet(sheet, element(), 844, 844)
  assert.match(sheet.style.transform, /^translate3d\(0\.00px, 1000\.00px, 0\)/)
  positionDrawerSheet(sheet, element(), 422, 844)
  assert.match(sheet.style.transform, /^translate3d\(0\.00px, 500\.00px, 0\)/)
})

test('a closing drawer finishes as soon as it reaches the bottom', () => {
  const sheet = element()
  settleDrawerSheet(sheet, element(), { open: false, from: 0, velocity: 420, vh: 844 })
  let frames = 0
  while (isDrawerSettling() && frames < 300) { runFrames(1); frames++ }
  assert.ok(frames < 22, `took ${frames} frames`)
  assert.equal(sheet.style.transform, 'translate3d(0, 100%, 0)')
})

test('the drawer slides frame by frame, never through element animations', () => {
  const sheet = { ...element(), animate: () => { throw new Error('animate was used') } }
  settleDrawerSheet(sheet, element(), { open: true, from: 600, velocity: -900, vh: 850 })
  runFrames(300)
  assert.equal(sheet.style.transform, 'translate3d(0, 0, 0)')
})

test('the page changes only once the drawer has come to rest', () => {
  let rests = 0
  settleDrawerSheet(element(), element(), { open: true, from: 600, velocity: -900, vh: 850, onRest: () => { rests++ } })
  runFrames(3)
  assert.equal(rests, 0)
  runFrames(300)
  assert.equal(rests, 1)
})

test('going back while the drawer is still opening closes it again', () => {
  const sheet = element()
  let rests = 0
  assert.equal(abandonDrawerOpening(), false)
  settleDrawerSheet(sheet, element(), { open: true, from: 600, velocity: -900, vh: 850, onRest: () => { rests++ } })
  runFrames(4)
  assert.equal(abandonDrawerOpening(), true)
  runFrames(300)
  assert.equal(rests, 0)
  assert.equal(sheet.dataset.drawerOpen, 'false')
  assert.equal(sheet.style.transform, 'translate3d(0, 100%, 0)')
  assert.equal(abandonDrawerOpening(), false)
})
