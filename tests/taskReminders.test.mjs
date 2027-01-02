import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildReminderPlan, collectDueTasks, createReminderTask, nextDueMs, parseReminderRequest, reminderIdFor, snoozeTask, taskDueMs, toLocalIso, QUICK_TIMES, quickTimeDue, quickTimeLabel, toDisplayTime,
} from '../src/utils/taskReminders.js'

const NOW = new Date(2026, 11, 30, 17, 13, 40).getTime()
const at = (day, h, m = 0) => new Date(2026, 11, day, h, m, 0).getTime()

test('reads every saved time format', () => {
  assert.equal(taskDueMs({ rawTime: '2026-12-30T18:00' }), at(30, 18))
  assert.equal(taskDueMs({ time: '2026-12-30 @ 18:00' }), at(30, 18))
  assert.equal(taskDueMs({ id: NOW, time: '18:00' }), at(30, 18))
  assert.equal(taskDueMs({ id: NOW, time: '01:00' }), at(31, 1))
  for (const time of ['ALL-DAY', 'ALL_DAY // DIRECTIVE', '', undefined]) assert.equal(taskDueMs({ id: NOW, time }), null)
})

test('a new reminder keeps its exact time', () => {
  const due = NOW + 60000
  const task = createReminderTask('Buy milk', due, NOW)
  assert.equal(taskDueMs(task), due)
  assert.equal(nextDueMs([task], NOW), due)
})

test('snooze moves a past reminder into the future', () => {
  const task = { id: 1, rawTime: '2026-12-30T17:00', time: '2026-12-30 @ 17:00', alarmTriggered: true }
  const next = snoozeTask(task, 15, NOW)
  assert.equal(taskDueMs(next), NOW + 15 * 60000)
  assert.equal(next.alarmTriggered, false)
})

test('due tasks are split into fresh and late, and handled ones are skipped', () => {
  const make = (id, ms, extra) => ({ id, rawTime: toLocalIso(ms), ...extra })
  const { fresh, late } = collectDueTasks([
    make('fresh', NOW - 5000),
    make('late', NOW - 3600000),
    make('old', NOW - 13 * 3600000),
    make('future', NOW + 5000),
    make('done', NOW - 5000, { done: true }),
    make('shown', NOW - 5000, { alarmTriggered: true }),
    null,
  ], NOW)
  assert.deepEqual(fresh.map((t) => t.id), ['fresh'])
  assert.deepEqual(late.map((t) => t.id), ['late'])
})

test('plan schedules upcoming, keeps fired ones and cancels removed ones', () => {
  const upcoming = { id: 'a', text: 'A', rawTime: toLocalIso(NOW + 60000) }
  const fired = { id: 'b', text: 'B', rawTime: toLocalIso(NOW - 60000) }
  const done = { id: 'c', text: 'C', rawTime: toLocalIso(NOW + 60000), done: true }
  const [a, b, c, gone] = ['a', 'b', 'c', 'gone'].map(reminderIdFor)
  const plan = buildReminderPlan([upcoming, fired, done], [b, c, gone], NOW)
  assert.deepEqual(plan.schedule.map((s) => s.id), [a])
  assert.deepEqual(plan.cancel, [c, gone])
  assert.deepEqual(plan.tracked, [a, b])
})

test('notification ids are stable positive 32-bit integers', () => {
  for (const id of [NOW, 'copilot_1_0', 'x', '']) {
    const value = reminderIdFor(id)
    assert.equal(value, reminderIdFor(id))
    assert.ok(Number.isInteger(value) && value > 0 && value <= 0x7fffffff)
  }
})

test('understands common reminder sentences', () => {
  const cases = [
    ['remind me to buy milk in 10 minutes', 'buy milk', NOW + 600000],
    ['Remind me in an hour to stretch', 'stretch', NOW + 3600000],
    ['remind me to rest in half an hour', 'rest', NOW + 1800000],
    ['in 5 minutes, remind me to call mom', 'call mom', NOW + 300000],
    ['remind me to call mom at 6pm', 'call mom', at(30, 18)],
    ['remind me to call mom at 6:30', 'call mom', at(30, 18, 30)],
    ['remind me at 5 to leave', 'leave', at(31, 5)],
    ['remind me to call the bank tomorrow at 9', 'call the bank', at(31, 9)],
    ['remind me to call the bank at 9am tomorrow', 'call the bank', at(31, 9)],
    ['remind me to lock up tonight at 11', 'lock up', at(30, 23)],
    ['remind me to buy milk and call mom at 6pm', 'buy milk and call mom', at(30, 18)],
    ['remind me to turn on the flashlight in 10 minutes', 'turn on the flashlight', NOW + 600000],
  ]
  for (const [input, text, dueMs] of cases) {
    const got = parseReminderRequest(input, NOW)
    assert.equal(got?.text, text, input)
    assert.equal(got.dueMs, dueMs, input)
    assert.equal(got.coversWholeInput, true, input)
  }
})

test('leaves unclear or combined requests alone', () => {
  for (const input of ['remind me to call mom', 'remind me at 25 to go', 'open youtube', 'remind me to meet Sam at 5 Main Street']) {
    assert.equal(parseReminderRequest(input, NOW), null, input)
  }
  assert.equal(parseReminderRequest('remind me to rest in 5 minutes and open YouTube', NOW).coversWholeInput, false)
})

test('quick times always lie ahead and say which day they mean', () => {
  const at = (h, m = 0) => new Date(2027, 0, 2, h, m).getTime()
  assert.equal(quickTimeDue('ALL_DAY', at(10)), null)
  assert.equal(quickTimeDue('HOUR', at(23, 30)), at(24, 30))
  assert.equal(quickTimeDue('EVENING', at(10)), at(18))
  assert.equal(quickTimeLabel('EVENING', at(10)), 'TODAY 18:00')
  for (const now of [at(18), at(20), at(23, 59)]) {
    assert.equal(quickTimeDue('EVENING', now), at(18 + 24))
    assert.equal(quickTimeLabel('EVENING', now), 'TOMORROW 18:00')
  }
  assert.equal(quickTimeDue('MORNING', at(0, 5)), at(9 + 24))
  for (const id of QUICK_TIMES.slice(1)) {
    const due = quickTimeDue(id, at(20))
    assert.equal(taskDueMs({ id: at(20), time: toDisplayTime(due), rawTime: toLocalIso(due) }), due)
  }
})
