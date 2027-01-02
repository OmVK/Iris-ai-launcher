const DAY_MS = 86400000
const LATE_WINDOW_MS = 12 * 3600000
const FRESH_WINDOW_MS = 120000
const MAX_SCHEDULED = 60

const pad = (n) => String(n).padStart(2, '0')

export const TASKS_CHANGED_EVENT = 'iris-day-tasks-changed'

export function toLocalIso(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function toDisplayTime(ms) {
  return toLocalIso(ms).slice(0, 16).replace('T', ' @ ')
}

export function isTaskDone(task) {
  return Boolean(task?.done || task?.completed)
}

export function taskDueMs(task) {
  if (!task) return null
  const raw = String(task.rawTime || task.time || '').replace(' @ ', 'T')
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) {
    const ms = new Date(raw).getTime()
    return Number.isNaN(ms) ? null : ms
  }
  const clock = raw.match(/^(\d{1,2}):(\d{2})$/)
  const createdAt = Number(task.id)
  if (clock && createdAt > 1e12) {
    const due = new Date(createdAt)
    due.setHours(Number(clock[1]), Number(clock[2]), 0, 0)
    if (due.getTime() < createdAt - 60000) due.setDate(due.getDate() + 1)
    return due.getTime()
  }
  return null
}

export function createReminderTask(text, dueMs, now = Date.now()) {
  return {
    id: now,
    text: String(text).trim().slice(0, 160),
    time: toDisplayTime(dueMs),
    rawTime: toLocalIso(dueMs),
    done: false,
    completed: false,
    alarmTriggered: false,
  }
}

export const QUICK_TIMES = ['ALL_DAY', 'HOUR', 'EVENING', 'MORNING']

export function quickTimeDue(id, now = Date.now()) {
  if (id === 'HOUR') return now + 3600000
  if (id !== 'EVENING' && id !== 'MORNING') return null
  const due = new Date(now)
  due.setHours(id === 'EVENING' ? 18 : 9, 0, 0, 0)
  if (id === 'MORNING' || due.getTime() <= now) due.setDate(due.getDate() + 1)
  return due.getTime()
}

export function quickTimeLabel(id, now = Date.now()) {
  if (id === 'HOUR') return '+1 HR'
  if (id === 'MORNING') return 'TOMORROW 09:00'
  if (id !== 'EVENING') return 'ALL-DAY'
  return new Date(quickTimeDue(id, now)).getDate() === new Date(now).getDate() ? 'TODAY 18:00' : 'TOMORROW 18:00'
}

export function snoozeTask(task, minutes = 15, now = Date.now()) {
  const dueMs = Math.max(now, taskDueMs(task) || 0) + minutes * 60000
  return {
    ...task,
    done: false,
    completed: false,
    alarmTriggered: false,
    time: toDisplayTime(dueMs),
    rawTime: toLocalIso(dueMs),
  }
}

export function collectDueTasks(tasks, now = Date.now()) {
  const fresh = []
  const late = []
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || isTaskDone(task) || task.alarmTriggered) continue
    const due = taskDueMs(task)
    if (due === null || due > now || now - due > LATE_WINDOW_MS) continue
    if (now - due < FRESH_WINDOW_MS) fresh.push(task)
    else late.push(task)
  }
  return { fresh, late }
}

export function nextDueMs(tasks, now = Date.now()) {
  let next = null
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || isTaskDone(task) || task.alarmTriggered) continue
    const due = taskDueMs(task)
    if (due !== null && due > now && (next === null || due < next)) next = due
  }
  return next
}

export function reminderIdFor(taskId) {
  const str = String(taskId)
  let hash = 0
  for (let i = 0; i < str.length; i++) hash = (Math.imul(hash, 31) + str.charCodeAt(i)) | 0
  return (hash & 0x3fffffff) + 0x40000000
}

export function buildReminderPlan(tasks, trackedIds = [], now = Date.now()) {
  const upcoming = []
  const keep = new Set()
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || task.id == null || isTaskDone(task)) continue
    const due = taskDueMs(task)
    if (due === null) continue
    const id = reminderIdFor(task.id)
    if (due > now + 1000) upcoming.push({ id, at: due, text: String(task.text || '') })
    else keep.add(id)
  }
  upcoming.sort((a, b) => a.at - b.at)
  const schedule = upcoming.slice(0, MAX_SCHEDULED)
  for (const item of schedule) keep.add(item.id)
  return {
    schedule,
    cancel: trackedIds.filter((id) => !keep.has(id)),
    tracked: schedule.map((s) => s.id).concat(trackedIds.filter((id) => keep.has(id) && !schedule.some((s) => s.id === id))),
  }
}

const IN_RE = /\bin\s+(\d{1,4}|an?|half\s+an)\s*(minutes?|mins?|hours?|hrs?|days?)\b/i
const AT_RE = /\b(?:(today|tomorrow|tonight)\s+)?at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?(?:\s+(today|tomorrow|tonight))?(?=\s*(?:$|[.,!?]|to\b))/i

function resolveClock(match, now) {
  const day = (match[1] || match[5] || '').toLowerCase()
  const minute = match[3] ? Number(match[3]) : 0
  const meridiem = (match[4] || '').toLowerCase().charAt(0)
  let hour = Number(match[2])
  if (hour > 23 || minute > 59 || (meridiem && (hour < 1 || hour > 12))) return null

  const at = (h, addDays = 0) => {
    const d = new Date(now)
    d.setDate(d.getDate() + addDays)
    d.setHours(h, minute, 0, 0)
    return d.getTime()
  }
  const ambiguous = !meridiem && hour >= 1 && hour <= 12
  if (meridiem === 'p' && hour < 12) hour += 12
  if (meridiem === 'a' && hour === 12) hour = 0

  if (day === 'tomorrow') return at(ambiguous && hour < 7 ? hour + 12 : hour, 1)
  if (day === 'tonight' && ambiguous && hour < 12) hour += 12
  else if (ambiguous) {
    const options = [at(hour % 12), at((hour % 12) + 12)].filter((ms) => ms > now)
    return options.length ? options[0] : at(hour % 12, 1)
  }
  const ms = at(hour)
  return ms > now ? ms : ms + DAY_MS
}

export function parseReminderRequest(input, now = Date.now()) {
  const request = String(input || '').trim().match(/^(.*?)\bremind\s+me\s+(.+)$/i)
  if (!request) return null
  const lead = request[1].replace(/\bplease\b/gi, '').replace(/[\s,:]+$/, '').trim()
  const leadHasTime = IN_RE.test(lead) || AT_RE.test(lead)
  const rest = leadHasTime ? `${lead} ${request[2]}` : request[2]

  let dueMs = null
  let matched = rest.match(IN_RE)
  if (matched) {
    const word = matched[1].toLowerCase()
    const amount = /^\d+$/.test(word) ? Number(word) : word.startsWith('half') ? 0.5 : 1
    const unit = matched[2].toLowerCase()
    const unitMs = unit.startsWith('d') ? DAY_MS : unit.startsWith('h') ? 3600000 : 60000
    if (amount > 0) dueMs = now + amount * unitMs
  } else {
    matched = rest.match(AT_RE)
    if (matched) dueMs = resolveClock(matched, now)
  }
  if (!dueMs || !matched) return null

  const text = rest
    .replace(matched[0], ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:to|that|about)\s+/i, '')
    .replace(/[\s.,!?]+$/, '')
  if (!text) return null
  const before = rest.slice(0, matched.index).trim()
  const after = rest.slice(matched.index + matched[0].length).replace(/[\s.,!?]+/g, '')
  return { text, dueMs, coversWholeInput: before === '' || after === '' }
}
