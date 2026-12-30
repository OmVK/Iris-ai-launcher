import test from 'node:test'
import assert from 'node:assert/strict'
import { isBackupDue, nextBackupAt, replaceBackup } from '../src/utils/backupSchedule.js'
import { isCheckDue } from '../src/utils/updateChecker.js'

const at = (...parts) => new Date(...parts).getTime()

test('daily, weekly and monthly backups come due on time', () => {
  const last = at(2026, 0, 31, 9)
  assert.equal(nextBackupAt('DAY', last), at(2026, 1, 1, 9))
  assert.equal(nextBackupAt('WEEK', last), at(2026, 1, 7, 9))
  assert.equal(nextBackupAt('MONTH', last), at(2026, 1, 28, 9))
  assert.equal(nextBackupAt('MONTH', at(2026, 11, 15, 9)), at(2027, 0, 15, 9))
  const state = { interval: 'DAY', folder: 'f', lastAt: last }
  assert.equal(isBackupDue(state, at(2026, 1, 1, 8)), false)
  assert.equal(isBackupDue(state, at(2026, 1, 1, 9)), true)
})

test('no backup runs when it is off, has no folder, or just failed', () => {
  const now = at(2026, 5, 1, 9)
  assert.equal(isBackupDue({ interval: 'OFF', folder: 'f' }, now), false)
  assert.equal(isBackupDue({ interval: 'DAY' }, now), false)
  assert.equal(isBackupDue({ interval: 'DAY', folder: 'f' }, now), true)
  assert.equal(isBackupDue({ interval: 'DAY', folder: 'f', lastTryAt: now - 60000 }, now), false)
  assert.equal(isBackupDue({ interval: 'DAY', folder: 'f', lastTryAt: now - 3600000 }, now), true)
  assert.equal(isBackupDue({ interval: 'MONTH', folder: 'f', lastAt: now + 86400000 }, now), true)
})

test('the old backup is deleted only after the new one is saved', async () => {
  const steps = []
  const kept = await replaceBackup(['old'], async () => { steps.push('saved'); return 'new' }, async (f) => { steps.push(`deleted ${f}`) })
  assert.deepEqual(steps, ['saved', 'deleted old'])
  assert.deepEqual(kept, ['new'])
  await assert.rejects(replaceBackup(['old'], async () => { throw new Error('full') }, async () => assert.fail('old backup was deleted')))
  assert.deepEqual(await replaceBackup(['stuck'], async () => 'new', async () => { throw new Error('no') }), ['new', 'stuck'])
})

test('updates are looked for once a day', () => {
  const day = 86400000
  assert.equal(isCheckDue(null, 5 * day, day), true)
  assert.equal(isCheckDue(5 * day - 1000, 5 * day, day), false)
  assert.equal(isCheckDue(4 * day, 5 * day, day), true)
  assert.equal(isCheckDue(6 * day, 5 * day, day), true)
})
