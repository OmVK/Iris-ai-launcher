import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeSavedData, PERSONAL_DATA_KEYS } from '../src/utils/backupMerge.js'

const merge = (key, current, saved) => JSON.parse(mergeSavedData(key, current && JSON.stringify(current), JSON.stringify(saved)))

test('restoring keeps newer tasks and brings back saved ones', () => {
  const merged = merge('iris_day_tasks', [{ id: 1, text: 'edited' }, { id: 3, text: 'new' }], [{ id: 1, text: 'saved' }, { id: 2, text: 'old' }])
  assert.deepEqual(merged, [{ id: 3, text: 'new' }, { id: 1, text: 'saved' }, { id: 2, text: 'old' }])
})

test('remembered facts are not doubled', () => {
  assert.deepEqual(merge('iris_long_term_memory_v1', ['likes tea', 'has a dog'], ['likes tea']), ['has a dog', 'likes tea'])
})

test('nothing on this phone means the backup is used as it is', () => {
  assert.deepEqual(merge('iris_voice_notes', null, [{ id: 1 }]), [{ id: 1 }])
  assert.equal(mergeSavedData('iris_voice_notes', 'broken{', '[1]'), '[1]')
})

test('a chat that continued after the backup is kept next to the saved one', () => {
  const saved = [{ id: 'default', log: ['hi', 'saved'] }]
  assert.deepEqual(merge('iris_assistant_sessions', [{ id: 'default', log: ['hi'] }], saved), saved)
  const merged = merge('iris_assistant_sessions', [{ id: 'default', log: ['hi', 'newer'] }], saved)
  assert.deepEqual(merged.map(c => c.id), ['default_before_restore', 'default'])
})

test('secure files from both sides stay reachable', () => {
  const merged = merge('iris_virtual_fs',
    { '/a': { type: 'dir', children: ['new.txt'] }, '/a/new.txt': { type: 'file', content: 'n' } },
    { '/a': { type: 'dir', children: ['old.txt'] }, '/a/old.txt': { type: 'file', content: 'o' } })
  assert.deepEqual(merged['/a'].children, ['new.txt', 'old.txt'])
  assert.ok(merged['/a/new.txt'] && merged['/a/old.txt'])
})

test('broken backup data is refused', () => {
  assert.throws(() => mergeSavedData(PERSONAL_DATA_KEYS[0], '[]', 'not json'))
})
