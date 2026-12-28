const FORMAT_VERSION = 1
const PBKDF2_ITERATIONS = 310000
const SALT_BYTES = 16
const IV_BYTES = 12

function bytesToBase64(bytes) {
  let binary = ''
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  for (let i = 0; i < view.length; i++) {
    binary += String.fromCharCode(view[i])
  }
  return btoa(binary)
}

function base64ToBytes(base64) {
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

async function deriveKey(password, salt, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder()
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

export async function encryptBackupPayload(payload, password, options = {}) {
  if (typeof password !== 'string' || password.length < 6) {
    throw new Error('Backup password must be at least 6 characters.')
  }
  const iterations = Number.isInteger(options.iterations) && options.iterations >= 100000
    ? options.iterations
    : PBKDF2_ITERATIONS
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const key = await deriveKey(password, salt, iterations)
  const plaintext = new TextEncoder().encode(JSON.stringify(payload))
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext
  )
  return {
    format: 'iris-encrypted-backup',
    version: FORMAT_VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  }
}

export async function decryptBackupPayload(envelope, password) {
  if (!envelope || envelope.format !== 'iris-encrypted-backup' || envelope.version !== FORMAT_VERSION) {
    throw new Error('Unsupported or invalid encrypted backup format.')
  }
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password is required to decrypt backup.')
  }
  const iterations = Number(envelope.iterations)
  if (!Number.isInteger(iterations) || iterations < 100000) {
    throw new Error('Invalid KDF iteration count in backup envelope.')
  }
  const salt = base64ToBytes(envelope.salt)
  const iv = base64ToBytes(envelope.iv)
  const ciphertext = base64ToBytes(envelope.ciphertext)
  const key = await deriveKey(password, salt, iterations)
  let plaintext
  try {
    plaintext = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    )
  } catch {
    throw new Error('Incorrect password or corrupted backup file.')
  }
  return JSON.parse(new TextDecoder().decode(plaintext))
}
