const APP_LOCK_MS = { 'Immediate': 0, '30 seconds': 30000, '1 minute': 60000, '5 minutes': 300000 }

export function readLockSettings() {
  let vaultMs = 0
  let label = 'Immediate'
  try {
    vaultMs = parseInt(localStorage.getItem('vault_auto_lock') || '0', 10) || 0
    label = localStorage.getItem('iris_app_lock_timeout') || 'Immediate'
  } catch {}
  return { vaultMs, label }
}

export function lockDelayMs({ vaultMs, label }) {
  const limits = [vaultMs, APP_LOCK_MS[label]].filter(ms => ms > 0)
  return limits.length > 0 ? Math.min(...limits) : null
}

export function locksOnLeave({ label }) {
  return label !== 'Screen off' && !(APP_LOCK_MS[label] > 0)
}

export function shouldLockAfterAway(settings, awayMs) {
  if (locksOnLeave(settings)) return true
  const limit = lockDelayMs(settings)
  return limit !== null && awayMs >= limit
}
