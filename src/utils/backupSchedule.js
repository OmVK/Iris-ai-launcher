export const AUTO_BACKUP_CHOICES = [
  { id: 'OFF', label: 'Off' },
  { id: 'DAY', label: 'Daily' },
  { id: 'WEEK', label: 'Weekly' },
  { id: 'MONTH', label: 'Monthly' },
]

const RETRY_MS = 60 * 60 * 1000

export function nextBackupAt(interval, lastAt) {
  const next = new Date(lastAt)
  if (interval === 'DAY') next.setDate(next.getDate() + 1)
  else if (interval === 'WEEK') next.setDate(next.getDate() + 7)
  else if (interval === 'MONTH') {
    const day = next.getDate()
    next.setDate(1)
    next.setMonth(next.getMonth() + 1)
    next.setDate(Math.min(day, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()))
  } else return null
  return next.getTime()
}

export function isBackupDue({ interval, folder, lastAt = 0, lastTryAt = 0 } = {}, now = Date.now()) {
  if (!folder || nextBackupAt(interval, now) === null) return false
  if (lastTryAt <= now && now - lastTryAt < RETRY_MS && lastTryAt > lastAt) return false
  return !lastAt || lastAt > now || now >= nextBackupAt(interval, lastAt)
}

export async function replaceBackup(oldFiles, write, remove) {
  const saved = await write()
  const left = []
  for (const file of oldFiles) {
    if (file === saved) continue
    try {
      await remove(file)
    } catch {
      left.push(file)
    }
  }
  return [saved, ...left]
}
