import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isVaultMediaFile,
  classifyVaultMediaType,
  buildVaultFileName,
  VAULT_FOLDERS
} from '../src/utils/privateVaultUtils.js'

test('isVaultMediaFile and classifyVaultMediaType support photos, videos, and audio', () => {
  assert.equal(isVaultMediaFile('IMG_20261222.heic'), true)
  assert.equal(isVaultMediaFile('clip.mp4'), true)
  assert.equal(isVaultMediaFile('note.txt'), false)

  assert.equal(classifyVaultMediaType('holiday.jpg'), 'photo')
  assert.equal(classifyVaultMediaType('holiday.webp'), 'photo')
  assert.equal(classifyVaultMediaType('concert.mp4'), 'video')
  assert.equal(classifyVaultMediaType('memo.m4a'), 'audio')
})

test('buildVaultFileName produces collision-free sanitized filenames with original extension', () => {
  const name = buildVaultFileName('My Secret Photo (1).png', 1700000000000, 2)
  assert.equal(name, 'vault_1700000000000_2_My_Secret_Photo_1.png')
  assert.equal(buildVaultFileName('', 1700000000000, 0), 'vault_1700000000000_0_media.jpg')
  assert.deepEqual(VAULT_FOLDERS, ['private_vault', 'silent_captures'])
})

test('getVaultMimeType maps image, video, and audio extensions accurately', async () => {
  const { getVaultMimeType } = await import('../src/utils/privateVaultUtils.js')
  assert.equal(getVaultMimeType('photo.png'), 'image/png')
  assert.equal(getVaultMimeType('photo.webp'), 'image/webp')
  assert.equal(getVaultMimeType('photo.heic'), 'image/heic')
  assert.equal(getVaultMimeType('photo.jpg'), 'image/jpeg')
  assert.equal(getVaultMimeType('clip.mp4'), 'video/mp4')
  assert.equal(getVaultMimeType('note.m4a'), 'audio/mp4')
})

test('encrypted vault files keep the type of the original file', async () => {
  const { getVaultMimeType, isEncryptedVaultFile, originalVaultName } = await import('../src/utils/privateVaultUtils.js')
  assert.equal(isVaultMediaFile('clip.mp4.enc'), true)
  assert.equal(isVaultMediaFile('clip.mp4.enc.part'), false)
  assert.equal(isVaultMediaFile('Threat.enc'), false)
  assert.equal(classifyVaultMediaType('clip.mp4.enc'), 'video')
  assert.equal(getVaultMimeType('photo.png.enc'), 'image/png')
  assert.equal(originalVaultName('photo.png.enc'), 'photo.png')
  assert.equal(isEncryptedVaultFile('photo.png'), false)
})
