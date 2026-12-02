const STORAGE_KEY = 'iris_launch_signals_v1'
const MAX_EVENTS = 300

function loadEvents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function recordAppLaunch(packageId) {
  if (!packageId || typeof packageId !== 'string') return
  try {
    const now = new Date()
    const events = loadEvents()
    events.push({
      p: packageId,
      h: now.getHours(),
      d: now.getDay(),
      t: now.getTime(),
    })
    if (events.length > MAX_EVENTS) {
      events.splice(0, events.length - MAX_EVENTS)
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events))
  } catch {
    // ignore storage quota errors
  }
}

export function getPredictedApps(installedApps = [], limit = 5) {
  if (!Array.isArray(installedApps) || installedApps.length === 0) return []
  const events = loadEvents()
  if (events.length === 0) return []

  const now = new Date()
  const nowMs = now.getTime()
  const currHour = now.getHours()
  const currDay = now.getDay()
  const scores = new Map()

  for (const ev of events) {
    if (!ev || !ev.p) continue
    const ageHours = Math.max(0.1, (nowMs - (ev.t || 0)) / 3600000)
    const recencyWeight = 1 / (1 + ageHours / 48)
    const hourDiff = Math.min(Math.abs(currHour - ev.h), 24 - Math.abs(currHour - ev.h))
    const timeAffinity = hourDiff <= 2 ? 2.4 : (hourDiff <= 4 ? 1.4 : 0.7)
    const dayBonus = ev.d === currDay ? 1.25 : 1.0
    scores.set(ev.p, (scores.get(ev.p) || 0) + recencyWeight * timeAffinity * dayBonus)
  }

  const byPkg = new Map()
  for (const app of installedApps) {
    if (app?.packageId) byPkg.set(app.packageId, app)
  }

  return Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([pkg]) => byPkg.get(pkg))
    .filter(Boolean)
    .slice(0, limit)
}
