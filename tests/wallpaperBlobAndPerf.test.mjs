import test from 'node:test'
import assert from 'node:assert/strict'
import { dataUriToBlob, sanitizeRestoredPage } from '../src/utils/wallpaperBlobUrl.js'

test('dataUriToBlob converts base64 data URI or raw base64 into a binary Blob without keeping duplicate string copies', async () => {
  const sampleBase64 = Buffer.from('hello-iris-wallpaper').toString('base64')
  const blobFromDataUri = dataUriToBlob(`data:image/png;base64,${sampleBase64}`)
  assert.ok(blobFromDataUri instanceof Blob)
  assert.equal(blobFromDataUri.type, 'image/png')
  assert.equal(await blobFromDataUri.text(), 'hello-iris-wallpaper')

  const blobFromRaw = dataUriToBlob(sampleBase64)
  assert.ok(blobFromRaw instanceof Blob)
  assert.equal(blobFromRaw.type, 'image/jpeg')
  assert.equal(await blobFromRaw.text(), 'hello-iris-wallpaper')
})

test('dataUriToBlob returns null for http/blob URLs or invalid empty strings', () => {
  assert.equal(dataUriToBlob(''), null)
  assert.equal(dataUriToBlob('https://localhost/__iris_wallpaper__'), null)
  assert.equal(dataUriToBlob('blob:https://localhost/1234'), null)
})

test('sanitizeRestoredPage restores safe launcher pages and rejects locked/private pages on cold renderer recovery', () => {
  assert.equal(sanitizeRestoredPage('drawer'), 'drawer')
  assert.equal(sanitizeRestoredPage('assistant'), 'assistant')
  assert.equal(sanitizeRestoredPage('private'), 'home')
  assert.equal(sanitizeRestoredPage('unknown_page'), 'home')
})
