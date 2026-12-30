export const SENSITIVE_PERMISSIONS = [
  { key: 'accessibility', label: 'SCREEN CONTROL', icon: 'accessibility_new', risk: 45 },
  { key: 'notifications', label: 'NOTIFICATIONS', icon: 'notifications', risk: 25 },
  { key: 'camera', label: 'CAM', icon: 'photo_camera', risk: 25 },
  { key: 'microphone', label: 'MIC', icon: 'mic', risk: 25 },
  { key: 'location', label: 'GPS', icon: 'location_on', risk: 20 },
  { key: 'sms', label: 'SMS', icon: 'sms', risk: 20 },
  { key: 'all_files', label: 'ALL FILES', icon: 'folder_open', risk: 20 },
  { key: 'overlay', label: 'OVER OTHER APPS', icon: 'layers', risk: 15 },
  { key: 'contacts', label: 'CONTACTS', icon: 'contacts', risk: 15 },
  { key: 'phone', label: 'PHONE', icon: 'call', risk: 15 },
  { key: 'storage', label: 'STORAGE', icon: 'folder', risk: 10 },
]

export function rateAppPermissions(granted) {
  if (!Array.isArray(granted)) return { permissions: [], riskScore: -1, riskLevel: 'UNKNOWN' }
  const riskScore = Math.min(100, granted.reduce(
    (total, key) => total + (SENSITIVE_PERMISSIONS.find(p => p.key === key)?.risk || 0), 0
  ))
  const riskLevel = riskScore >= 60 ? 'CRITICAL' : riskScore >= 40 ? 'HIGH' : riskScore >= 20 ? 'MEDIUM' : 'LOW'
  return { permissions: granted, riskScore, riskLevel }
}

const FAILED_UNLOCKS_KEY = 'iris_failed_unlocks'
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function getFailedUnlocks() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAILED_UNLOCKS_KEY))
    return Array.isArray(saved) ? saved.filter(Number.isFinite) : []
  } catch {
    return []
  }
}

export function recordFailedUnlock(now = Date.now()) {
  localStorage.setItem(FAILED_UNLOCKS_KEY, JSON.stringify([...getFailedUnlocks(), now].slice(-100)))
}

export function findPlainApiKeys(names) {
  return names.filter(name => /_api_key$/.test(name) && !/^(ks_|iris_enc_|iris_has_)/.test(name))
}

const SEVERITY_COST = { critical: 25, high: 15, medium: 8, low: 3 }

export function scoreThreats(threats) {
  return Math.max(0, threats.reduce((score, t) => score - (SEVERITY_COST[t.severity] || 0), 100))
}

export function assessVault({ failedUnlocks, photoCount, hasPin, lockedCount, storageNames, posture, now = Date.now() }) {
  const threats = []
  const recent = failedUnlocks.filter(time => now - time < WEEK_MS).length
  if (recent > 0) {
    threats.push({ id: 'failed_unlocks', title: 'Failed Unlock Attempts', desc: `${recent} wrong PIN ${recent === 1 ? 'entry' : 'entries'} in the last 7 days.`, severity: recent >= 3 ? 'high' : 'medium', icon: 'gpp_maybe' })
  }
  if (photoCount > 0) {
    threats.push({ id: 'intruder_photos', title: 'Intruder Photos', desc: `${photoCount} photo(s) of failed unlocks are waiting for your review.`, severity: 'medium', icon: 'photo_camera' })
  }
  if (!hasPin) {
    threats.push({ id: 'no_pin', title: 'No Personal Vault PIN', desc: 'The vault still opens with the current time. Create your own PIN.', severity: 'high', icon: 'password' })
  }
  const plainKeys = findPlainApiKeys(storageNames)
  if (plainKeys.length > 0) {
    threats.push({ id: 'exposed_keys', title: 'Unencrypted API Keys', desc: `${plainKeys.length} API key(s) are saved without encryption.`, severity: 'high', icon: 'key' })
  }
  if (posture && !posture.isScreenLockSecure) {
    threats.push({ id: 'no_screen_lock', title: 'No Screen Lock', desc: 'Anyone holding this phone can open it.', severity: 'critical', icon: 'lock_open' })
  }
  if (posture?.isRootDetected) {
    threats.push({ id: 'rooted', title: 'Root Access Found', desc: 'Other apps with root access can read private data.', severity: 'high', icon: 'gpp_bad' })
  }
  if (lockedCount === 0) {
    threats.push({ id: 'no_locks', title: 'No Apps Locked', desc: 'No apps are currently protected by the vault.', severity: 'low', icon: 'lock_open' })
  }
  return { threats, score: scoreThreats(threats) }
}
