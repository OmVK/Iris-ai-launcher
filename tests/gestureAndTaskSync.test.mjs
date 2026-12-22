import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyHomeGesture } from '../src/utils/gestureClassifier.js'
import { normalizeCopilotSavedTask } from '../src/utils/copilotTaskSync.js'

test('classifyHomeGesture detects pinch_in when maxTouchCount reached 2 even if one finger lifted early', () => {
  const res = classifyHomeGesture({
    deltaX: 12,
    deltaY: -18,
    startY: 320,
    viewportHeight: 840,
    duration: 280,
    maxTouchCount: 2,
    pinchRatio: 0.62
  })
  assert.equal(res, 'pinch_in')
})

test('classifyHomeGesture detects two_finger_swipe_up and two_finger_swipe_down using peak maxTouchCount', () => {
  assert.equal(
    classifyHomeGesture({
      deltaX: 8,
      deltaY: -95,
      startY: 500,
      viewportHeight: 840,
      duration: 240,
      maxTouchCount: 2,
      pinchRatio: 0.96
    }),
    'two_finger_swipe_up'
  )

  assert.equal(
    classifyHomeGesture({
      deltaX: -6,
      deltaY: 88,
      startY: 260,
      viewportHeight: 840,
      duration: 240,
      maxTouchCount: 2,
      pinchRatio: 1.04
    }),
    'two_finger_swipe_down'
  )
})

test('classifyHomeGesture excludes bottom 64px system navigation swipe up for 1-finger gestures', () => {
  assert.equal(
    classifyHomeGesture({
      deltaX: 4,
      deltaY: -110,
      startY: 800,
      viewportHeight: 840,
      duration: 180,
      maxTouchCount: 1,
      pinchRatio: 0
    }),
    null
  )

  assert.equal(
    classifyHomeGesture({
      deltaX: 4,
      deltaY: -110,
      startY: 600,
      viewportHeight: 840,
      duration: 180,
      maxTouchCount: 1,
      pinchRatio: 0
    }),
    'swipe_up'
  )
})

test('normalizeCopilotSavedTask handles legacy string and structured JSON time reminder tasks', () => {
  const plain = normalizeCopilotSavedTask('Buy coffee beans', 1700000000000, 0)
  assert.equal(plain.id, 'copilot_1700000000000_0')
  assert.equal(plain.text, 'Buy coffee beans')
  assert.equal(plain.time, '')
  assert.equal(plain.done, false)

  const jsonReminder = normalizeCopilotSavedTask(
    JSON.stringify({
      text: 'Alex: Call me at 6:30 PM',
      rawTime: '2026-12-22T18:30',
      time: '2026-12-22 @ 18:30'
    }),
    1700000000000,
    1
  )
  assert.equal(jsonReminder.id, 'copilot_1700000000000_1')
  assert.equal(jsonReminder.text, 'Alex: Call me at 6:30 PM')
  assert.equal(jsonReminder.rawTime, '2026-12-22T18:30')
  assert.equal(jsonReminder.time, '2026-12-22 @ 18:30')
  assert.equal(jsonReminder.done, false)
})
