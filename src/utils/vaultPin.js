import { encryptText, decryptText, encodeBase64, decodeBase64 } from './secureStorage'

const STORED_KEY = 'ks_vault_pin'
const ITERATIONS = 210000

async function derive(pin, salt) {
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, baseKey, 256)
  return encodeBase64(bits)
}

export function hasVaultPin() {
  return localStorage.getItem(STORED_KEY) !== null
}

export async function checkVaultPin(pin) {
  try {
    const { salt, hash } = JSON.parse(await decryptText(localStorage.getItem(STORED_KEY)))
    return await derive(pin, decodeBase64(salt)) === hash
  } catch (e) {
    console.warn('Vault PIN could not be read:', e)
    return false
  }
}

export async function setVaultPin(pin) {
  if (!/^\d{4}$/.test(pin)) return false
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(pin, salt)
  localStorage.setItem(STORED_KEY, await encryptText(JSON.stringify({ salt: encodeBase64(salt), hash })))
  return checkVaultPin(pin)
}
