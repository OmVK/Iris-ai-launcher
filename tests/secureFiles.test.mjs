import test from 'node:test'
import assert from 'node:assert/strict'

class Storage {
  #items = new Map()
  getItem(key) { return this.#items.has(key) ? this.#items.get(key) : null }
  setItem(key, value) { this.#items.set(key, String(value)) }
  removeItem(key) { this.#items.delete(key) }
}

const dbStore = new Map()
const later = (request, result) => {
  request.result = result
  queueMicrotask(() => request.onsuccess?.())
  return request
}
const db = {
  transaction() {
    const tx = {
      objectStore: () => ({
        get: (key) => later({}, dbStore.get(key)),
        put: (value, key) => { dbStore.set(key, value); queueMicrotask(() => tx.oncomplete?.()) },
      }),
    }
    return tx
  },
}

globalThis.Storage = Storage
globalThis.localStorage = new Storage()
globalThis.window = new EventTarget()
globalThis.indexedDB = { open: () => later({}, db) }

const raw = {
  get: Storage.prototype.getItem.bind(localStorage),
  set: Storage.prototype.setItem.bind(localStorage),
}
const KEY = 'iris_virtual_fs'
const files = JSON.stringify({ '/vault_private/doctor.txt': { type: 'file', content: 'Doctor MARKER pills' } })

raw.set(KEY, files)
const { SecureStorage, isProtectedKey } = await import('../src/utils/secureStorage.js')
const { searchRAG } = await import('../src/components/RagEngine.js')

test('a failed encryption keeps the original files', async () => {
  const encrypt = crypto.subtle.encrypt
  crypto.subtle.encrypt = () => Promise.reject(new Error('keystore broken'))
  await SecureStorage.migrateAll()
  crypto.subtle.encrypt = encrypt
  assert.equal(raw.get(KEY), files)
  assert.equal(localStorage.getItem(KEY), files)
})

test('existing files are encrypted without losing anything', async () => {
  await SecureStorage.migrateAll()
  assert.equal(raw.get(KEY), null)
  assert.ok(raw.get(`ks_${KEY}`))
  assert.ok(!raw.get(`ks_${KEY}`).includes('MARKER'))
  assert.equal(localStorage.getItem(KEY), files)
  assert.equal(await SecureStorage.getItem(KEY), files)
  assert.ok(isProtectedKey(KEY))
})

test('quick successive saves keep the last one', async () => {
  for (let i = 0; i < 20; i++) localStorage.setItem(KEY, `version ${i}`)
  assert.equal(await SecureStorage.whenSaved(KEY), true)
  assert.equal(await SecureStorage.getItem(KEY), 'version 19')
  assert.equal(raw.get(KEY), null)
})

test('a failed save is reported', async () => {
  const encrypt = crypto.subtle.encrypt
  crypto.subtle.encrypt = () => Promise.reject(new Error('keystore broken'))
  localStorage.setItem(KEY, 'not saved')
  assert.equal(await SecureStorage.whenSaved(KEY), false)
  crypto.subtle.encrypt = encrypt
})

test('secure files never reach the AI search', () => {
  localStorage.setItem(KEY, files)
  raw.set('iris_voice_notes', JSON.stringify([{ id: 1, text: 'buy milk' }]))
  assert.deepEqual(searchRAG('what did my doctor say about pills'), [])
  assert.equal(searchRAG('milk').length, 1)
})

test('removing files also removes the encrypted copy', async () => {
  localStorage.removeItem(KEY)
  await SecureStorage.whenSaved(KEY)
  assert.equal(raw.get(`ks_${KEY}`), null)
  assert.equal(localStorage.getItem(KEY), null)
})

test('very long secrets can be encoded', async () => {
  const { encodeBase64, decodeBase64 } = await import('../src/utils/secureStorage.js')
  const bytes = new Uint8Array(300000).map((_, i) => i % 256)
  assert.deepEqual(decodeBase64(encodeBase64(bytes)), bytes)
})
