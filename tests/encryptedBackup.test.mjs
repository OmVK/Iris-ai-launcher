import test from 'node:test'
import assert from 'node:assert/strict'
import { encryptBackupPayload, decryptBackupPayload } from '../src/utils/encryptedBackup.js'

test('encryptBackupPayload and decryptBackupPayload round-trip complex launcher data', async () => {
  const payload = {
    version: '6.9.1',
    theme: 'CYBER',
    lockedApps: ['com.whatsapp', 'com.whatsapp__u95'],
    notes: [{ id: '1', text: 'secret note' }],
  }
  const envelope = await encryptBackupPayload(payload, 'correct-horse-battery-staple', { iterations: 100000 })
  assert.equal(envelope.format, 'iris-encrypted-backup')
  assert.equal(envelope.cipher, 'AES-256-GCM')
  assert.ok(!JSON.stringify(envelope).includes('secret note'))

  const restored = await decryptBackupPayload(envelope, 'correct-horse-battery-staple')
  assert.deepEqual(restored, payload)
})

test('decryptBackupPayload rejects wrong password and tampered ciphertext', async () => {
  const envelope = await encryptBackupPayload({ ok: true }, 'strong-passphrase', { iterations: 100000 })
  await assert.rejects(() => decryptBackupPayload(envelope, 'wrong-passphrase'))

  const tampered = { ...envelope, ciphertext: envelope.ciphertext.slice(0, -2) + 'AA' }
  await assert.rejects(() => decryptBackupPayload(tampered, 'strong-passphrase'))
})

test('encryptBackupPayload rejects short passwords and invalid envelopes', async () => {
  await assert.rejects(() => encryptBackupPayload({ a: 1 }, '12345'))
  await assert.rejects(() => decryptBackupPayload({ format: 'other' }, 'strong-passphrase'))
})
