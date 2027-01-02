import { getScreenContext, getScreenTimeStats, getSystemInfo, injectTextToActiveInput } from '../components/LauncherPlugin'
import { useNotificationStore, detectScamRisk } from '../stores/notificationStore'
import { LOOKUPS, mathExpression } from './commandIntent'
import { NEEDS } from './actionOutcome'
import { safeEvaluate } from './safeMath'
import { fetchCurrentWeather } from './weather'

const readList = (key) => {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

const recentNotifications = () => useNotificationStore.getState().history || []

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

async function readOtp(lower, report) {
  let foundOtp = ''
  for (const n of recentNotifications()) {
    if (n.otpCode) { foundOtp = String(n.otpCode); break }
    const m = `${n.title || ''} ${n.text || ''}`.match(/\b(\d{4,8})\b/)
    if (m) { foundOtp = m[1]; break }
  }
  if (!foundOtp) {
    const screen = await getScreenContext()
    if (screen?.success && Array.isArray(screen.texts)) {
      const joined = screen.texts.join(' ')
      const m = joined.match(/(?:code|otp|pin|verification|passcode)[^0-9]{0,20}\b(\d{4,8})\b/i) || joined.match(/\b(\d{4,8})\b/)
      if (m) foundOtp = m[1]
    }
  }
  if (!foundOtp) {
    report.logs.push('No recent OTP or verification code found in notifications or on screen.')
    report.badges.push({ icon: 'key_off', label: 'No OTP Found', ok: false })
    return
  }
  const copied = await copyText(foundOtp)
  if (/^copy\b/.test(lower)) await injectTextToActiveInput(foundOtp).catch(() => {})
  report.note(`Your latest verification code is ${foundOtp}${copied ? ' (copied to clipboard)' : ''}.`, 'key', `OTP: ${foundOtp}${copied ? ' (Copied)' : ''}`)
}

function digestNotifications(report) {
  const history = recentNotifications()
  if (history.length === 0) {
    report.note('You are all caught up — zero unread notifications in your archive.', 'done_all', 'All Caught Up')
    return
  }
  const byApp = {}
  let latestOtp = null
  let scamCount = 0
  for (const n of history.slice(0, 25)) {
    const app = n.appName || 'App'
    if (!byApp[app]) byApp[app] = { count: 0, senders: new Set() }
    byApp[app].count++
    if (n.title && n.title !== app) byApp[app].senders.add(n.title.split('•')[0].trim())
    if (!latestOtp && n.otpCode) latestOtp = n.otpCode
    if (n.scamRisk || detectScamRisk(`${n.title || ''} ${n.text || ''}`)) scamCount++
  }
  const parts = Object.entries(byApp).slice(0, 4).map(([app, data]) => {
    const senderList = Array.from(data.senders).slice(0, 2).join(', ')
    return `${data.count} from ${app}${senderList ? ` (${senderList})` : ''}`
  })
  let digest = `Digest (${history.length} total): ${parts.join('; ')}.`
  if (latestOtp) digest += ` Latest OTP: ${latestOtp}.`
  if (scamCount > 0) digest += ` ⚠ ${scamCount} message(s) flagged as potential scam.`
  report.note(digest, 'summarize', `${history.length} Notifs Summarized`)
  if (latestOtp) report.badges.push({ icon: 'key', label: `OTP: ${latestOtp}`, ok: true })
  if (scamCount > 0) report.badges.push({ icon: 'warning', label: `⚠ ${scamCount} Scam Risk`, ok: false })
}

async function checkScam(report) {
  const screen = await getScreenContext().catch(() => null)
  const canRead = Boolean(screen?.success && Array.isArray(screen.texts))
  const screenText = canRead ? screen.texts.join(' ') : ''
  const recentText = recentNotifications().slice(0, 5).map((n) => `${n.title} ${n.text}`).join(' ')
  const risk = detectScamRisk(screenText) || detectScamRisk(recentText)
  if (risk) {
    report.logs.push(`⚠ Security Alert: Detected "${risk}". Avoid tapping unknown links or sharing OTP/KYC credentials.`)
    report.badges.push({ icon: 'gpp_bad', label: `⚠ ${risk.slice(0, 22)}`, ok: false })
  } else if (canRead) {
    report.note('Security Scan Complete: No phishing links, masked short-URLs, or scam urgency triggers detected on screen or in recent messages.', 'verified_user', 'Screen & Messages Safe')
  } else {
    report.fail(`No scam signs in your recent messages, but the screen was not checked. ${NEEDS.accessibility}`, 'gpp_maybe', 'Screen Not Checked', 'permission')
  }
}

async function dailyBrief(report) {
  const [info, weather] = await Promise.all([
    getSystemInfo().catch(() => null),
    fetchCurrentWeather().catch(() => null),
  ])
  const pendingTasks = readList('iris_day_tasks').filter((t) => !t.completed).length
  const unreadCount = recentNotifications().length
  const wText = weather ? `${weather.temp}°C (${String(weather.condition || 'UNKNOWN').replace(/_/g, ' ').toLowerCase()})` : 'Weather unavailable'
  const bText = info ? `Battery ${info.batteryLevel}% (${info.memAvail}MB free RAM)` : 'Device status unavailable'
  report.logs.push(`Now Brief: ${wText}, ${bText}. You have ${pendingTasks} pending tasks and ${unreadCount} recent notifications.`)
  report.badges.push(
    { icon: 'wb_sunny', label: weather ? `${weather.temp}°C` : 'No weather data', ok: Boolean(weather) },
    { icon: 'battery_charging_full', label: info ? `Bat ${info.batteryLevel}%` : 'No device data', ok: Boolean(info) },
    { icon: 'task_alt', label: `${pendingTasks} Tasks · ${unreadCount} Notifs`, ok: true }
  )
}

const RECALL_STOP_WORDS = new Set(['what', 'whats', 'where', 'when', 'did', 'is', 'my', 'the', 'i', 'put', 'keep', 'leave', 'tell', 'you'])

function recallMemory(lower, report) {
  if (/\b(?:battery|ip|otp|time|weather|schedule|screen\s*time|name)\b/i.test(lower)) return false
  const tokens = lower.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length >= 2 && !RECALL_STOP_WORDS.has(w))
  const hit = tokens.length > 0 && readList('iris_memory_vault').find((m) => {
    const text = String(m.text || '').toLowerCase()
    return tokens.some((token) => text.includes(token))
  })
  if (!hit) return false
  report.note(`From your memory vault: ${hit.text}.`, 'psychology', 'Recalled Memory')
  return true
}

const UNITS = [
  [/^(km|kilometer)/, /^(mi|mile)/, (v) => v * 0.621371, 'mi'],
  [/^(mi|mile)/, /^(km|kilometer)/, (v) => v * 1.60934, 'km'],
  [/^(kg|kilogram)/, /^(lb|pound)/, (v) => v * 2.20462, 'lbs'],
  [/^(lb|pound)/, /^(kg|kilogram)/, (v) => v * 0.453592, 'kg'],
  [/^(c|celsius)/, /^(f|fahrenheit)/, (v) => (v * 9) / 5 + 32, '°F'],
  [/^(f|fahrenheit)/, /^(c|celsius)/, (v) => ((v - 32) * 5) / 9, '°C'],
  [/^(m|meter)/, /^(ft|feet)/, (v) => v * 3.28084, 'ft'],
  [/^(ft|feet)/, /^(m|meter)/, (v) => v * 0.3048, 'm'],
]

function calculate(lower, report) {
  const pct = lower.match(LOOKUPS.percent)
  if (pct) {
    const ans = Number(((parseFloat(pct[1]) / 100) * parseFloat(pct[2])).toFixed(4))
    report.note(`${parseFloat(pct[1])}% of ${parseFloat(pct[2])} is ${ans}.`, 'calculate', `= ${ans}`)
    return
  }
  const unit = lower.match(LOOKUPS.unit)
  const rule = unit && UNITS.find(([from, to]) => from.test(unit[2]) && to.test(unit[3]))
  if (rule) {
    const value = parseFloat(unit[1])
    const formatted = Number(rule[2](value).toFixed(2))
    report.note(`${value} ${unit[2]} = ${formatted} ${rule[3]}.`, 'swap_horiz', `${formatted} ${rule[3]}`)
    return
  }
  const expression = mathExpression(lower)
  const val = expression ? safeEvaluate(expression) : NaN
  if (Number.isFinite(val)) {
    const cleanVal = Number(val.toFixed(4))
    report.note(`${expression} = ${cleanVal}.`, 'calculate', `= ${cleanVal}`)
  }
}

export async function runLookup(stepText, report) {
  const lower = stepText.toLowerCase().trim()

  if (LOOKUPS.storage.test(lower)) {
    const info = await getSystemInfo()
    if (info) report.note(`Device Storage: ${info.storageUsed ?? '--'}GB used out of ${info.storageTotal ?? '--'}GB total.`, 'storage', `${info.storageUsed ?? '--'}/${info.storageTotal ?? '--'}GB Used`)
    else report.fail('Could not read the storage. Android did not answer.', 'storage', 'No storage data')
    return
  }
  if (LOOKUPS.otp.test(lower)) return readOtp(lower, report)
  if (LOOKUPS.messages.test(lower)) {
    const messages = recentNotifications().filter((n) => /whatsapp|message|sms|telegram|instagram|signal|messenger|chat|phone|call/i.test(`${n.appName || ''} ${n.packageName || ''}`)).slice(0, 4)
    if (messages.length > 0) {
      const summary = messages.map((n) => `${n.title} (${n.appName}): "${n.text}"`).join(' | ')
      report.note(`You have ${messages.length} recent messages: ${summary}`, 'mark_chat_unread', `${messages.length} Messages`)
    } else {
      report.note('No new direct messages or calls in your recent notifications.', 'chat_bubble_outline', '0 Unread Messages')
    }
    return
  }
  if (LOOKUPS.brief.test(lower)) return dailyBrief(report)
  if (LOOKUPS.digest.test(lower)) return digestNotifications(report)
  if (LOOKUPS.scam.test(lower)) return checkScam(report)
  if (LOOKUPS.memories.test(lower)) {
    const mems = readList('iris_memory_vault')
    report.note(
      mems.length > 0
        ? `Your Encrypted Memories (${mems.length}): ${mems.slice(0, 6).map((m, i) => `${i + 1}. ${m.text}`).join(' | ')}`
        : 'Your Personal Memory Vault is currently empty. Say "Remember that my gate code is 4829" to save a memory.',
      'psychology', `${mems.length} Memories`)
    return
  }
  if (LOOKUPS.recall.test(lower) && recallMemory(lower, report)) return

  if (LOOKUPS.notes.test(lower)) {
    const notes = readList('iris_voice_notes')
    report.note(
      notes.length > 0
        ? `Saved Notes (${notes.length}): ${notes.slice(0, 5).map((n, i) => `${i + 1}. ${n.text}`).join(' | ')}`
        : 'You have no saved notes yet.',
      'sticky_note_2', `${notes.length} Notes`)
  }
  if (LOOKUPS.battery.test(lower)) {
    const info = await getSystemInfo()
    if (info) report.note(`Device Status: Battery ${info.batteryLevel}% (${info.batteryStatus}, ${info.batteryTemp}°C), RAM ${info.memUsed}MB/${info.memTotal}MB (${info.memAvail}MB free), Storage ${info.storageUsed}GB/${info.storageTotal}GB.`, 'battery_charging_full', `Battery ${info.batteryLevel}%`)
    else report.fail('Could not read the device status. Android did not answer.', 'battery_unknown', 'No device data')
  }
  if (LOOKUPS.screenTime.test(lower)) {
    const stats = await getScreenTimeStats()
    if (stats?.granted && Array.isArray(stats.apps)) {
      const hrs = Math.floor((stats.totalScreenTimeMs || 0) / 3600000)
      const mins = Math.round(((stats.totalScreenTimeMs || 0) % 3600000) / 60000)
      const topSummary = stats.apps.slice(0, 4).map((a) => `${a.label} (${a.minutes}m)`).join(', ')
      report.note(`Screen time today: ${hrs}h ${mins}m. Top apps: ${topSummary || 'None'}.`, 'schedule', `Screen Time ${hrs}h ${mins}m`)
    } else {
      report.fail('Could not read screen time. Allow Usage Access for IRIS in Android settings, then ask again.', 'schedule', 'Needs Usage Access', 'permission')
    }
  }
  if (LOOKUPS.notifications.test(lower)) {
    const recent = recentNotifications().slice(0, 5).map((n) => `[${n.appName}] ${n.title}: ${n.text}${n.otpCode ? ` (OTP: ${n.otpCode})` : ''}`)
    report.note(recent.length > 0 ? `Recent Notifications:\n${recent.join('\n')}` : 'No unread notifications in archive.', 'notifications', `${recent.length} Notifications`)
  }
  if (LOOKUPS.screen.test(lower)) {
    const screen = await getScreenContext()
    if (screen?.success && Array.isArray(screen.texts) && screen.texts.length > 0) {
      report.note(`Active Screen (${screen.appName || screen.packageName}): ${screen.texts.slice(0, 15).join(' | ')}`, 'visibility', 'Screen Analyzed')
    } else {
      report.fail(`Could not read the screen. ${NEEDS.accessibility}`, 'visibility_off', 'Needs Accessibility', 'permission')
    }
  }
  if (report.logs.length === 0) calculate(lower, report)
}
