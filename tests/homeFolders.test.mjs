import test from 'node:test'
import assert from 'node:assert/strict'
import { addAppToFolder, createFolder, removeAppFromFolders, renameFolder } from '../src/utils/homeFolders.js'

const folders = [
  { id: 'a', name: 'Chat', apps: ['one', 'two'] },
  { id: 'b', name: 'Work', apps: ['three'] },
]

test('an app lives in one folder only and empty folders disappear', () => {
  assert.deepEqual(addAppToFolder(folders, 'a', 'three'), [{ id: 'a', name: 'Chat', apps: ['one', 'two', 'three'] }])
  assert.deepEqual(addAppToFolder(folders, 'a', 'one')[0].apps, ['two', 'one'])
  assert.deepEqual(removeAppFromFolders(folders, 'three').map(f => f.id), ['a'])
})

test('unknown apps and folders change nothing', () => {
  assert.equal(removeAppFromFolders(folders, 'none'), folders)
  assert.equal(addAppToFolder(folders, 'none', 'three'), folders)
})

test('a new folder takes the app out of its old one and always has a name', () => {
  assert.deepEqual(createFolder(folders, '  ', 'one', 'c'), [
    { id: 'a', name: 'Chat', apps: ['two'] },
    folders[1],
    { id: 'c', name: 'Folder', apps: ['one'] },
  ])
  assert.equal(renameFolder(folders, 'b', ' Office ')[1].name, 'Office')
})
