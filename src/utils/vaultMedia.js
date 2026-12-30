import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Capacitor } from '@capacitor/core'
import { NativeLauncher, isNative } from '../components/LauncherPlugin'
import { encryptText, decryptText, encodeBase64, decodeBase64 } from './secureStorage'
import { getVaultMimeType, isEncryptedVaultFile } from './privateVaultUtils'

export const THREAT_DIR = 'Iris_Threats'
const FORMAT = 'iris-photo-v1'

async function encryptPhoto(dataUri) {
  const rawKey = crypto.getRandomValues(new Uint8Array(32))
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(dataUri))
  const wrappedKey = await encryptText(encodeBase64(rawKey))
  return [FORMAT, wrappedKey, encodeBase64(iv), encodeBase64(ciphertext)].join(':')
}

async function decryptPhoto(text) {
  const [format, wrappedKey, iv, ciphertext] = text.split(':')
  if (format !== FORMAT) throw new Error('Unknown photo format')
  const rawKey = decodeBase64(await decryptText(wrappedKey))
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodeBase64(iv) }, key, decodeBase64(ciphertext))
  return new TextDecoder().decode(plain)
}

export async function saveThreatPhoto(name, dataUri) {
  const data = await encryptPhoto(dataUri)
  await Filesystem.mkdir({ path: THREAT_DIR, directory: Directory.Data, recursive: true }).catch(() => {})
  await Filesystem.writeFile({ path: `${THREAT_DIR}/${name}.enc`, data, directory: Directory.Data, encoding: Encoding.UTF8 })
}

export async function readThreatPhoto(name) {
  const { data } = await Filesystem.readFile({ path: `${THREAT_DIR}/${name}`, directory: Directory.Data, encoding: Encoding.UTF8 })
  return name.endsWith('.enc') ? decryptPhoto(data) : data
}

async function encryptThreatPhotos() {
  const { files } = await Filesystem.readdir({ path: THREAT_DIR, directory: Directory.Data }).catch(() => ({ files: [] }))
  for (const { name } of files.filter(f => f.name.endsWith('.txt'))) {
    try {
      const original = await readThreatPhoto(name)
      const target = name.slice(0, -4)
      await saveThreatPhoto(target, original)
      if (await readThreatPhoto(`${target}.enc`) !== original) throw new Error('Verification failed')
      await Filesystem.deleteFile({ path: `${THREAT_DIR}/${name}`, directory: Directory.Data })
    } catch (e) {
      console.warn('Threat photo encryption failed, original kept:', name, e)
    }
  }
}

let migration = null

export function encryptExistingMedia() {
  if (!migration) {
    migration = Promise.all([
      encryptThreatPhotos(),
      isNative ? NativeLauncher.encryptVaultMedia() : null
    ]).catch(e => console.warn('Vault encryption failed:', e))
  }
  return migration
}

export async function readVaultPhoto(folder, name) {
  const { data } = isEncryptedVaultFile(name)
    ? await NativeLauncher.readVaultPhoto({ folder, fileName: name })
    : await Filesystem.readFile({ path: `${folder}/${name}`, directory: Directory.Data })
  return `data:${getVaultMimeType(name)};base64,${data}`
}

export async function openVaultPlayback(folder, name) {
  const { uri, session } = isEncryptedVaultFile(name)
    ? await NativeLauncher.openVaultMedia({ folder, fileName: name })
    : await Filesystem.getUri({ path: `${folder}/${name}`, directory: Directory.Data })
  return { src: Capacitor.convertFileSrc(uri), session }
}

export async function closeVaultPlayback(playback) {
  if (playback?.session) await NativeLauncher.closeVaultMedia({ session: playback.session })
}
