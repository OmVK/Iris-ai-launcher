import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { secureDataReady } from './secureStorage'
import { TASKS_CHANGED_EVENT, buildReminderPlan, createReminderTask } from './taskReminders'

const TASKS_KEY = 'iris_day_tasks'
const TRACKED_KEY = 'iris_task_reminder_ids'
const CHANNEL_ID = 'iris_reminders'

const scheduledThisRun = new Map()
let channelReady = false
let queue = Promise.resolve()

export function readDayTasks() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function readTrackedIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TRACKED_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter(Number.isInteger) : []
  } catch {
    return []
  }
}

export async function canShowReminders({ ask = false } = {}) {
  if (!Capacitor.isNativePlatform()) return false
  try {
    let { display } = await LocalNotifications.checkPermissions()
    if (ask && display === 'prompt') display = (await LocalNotifications.requestPermissions()).display
    return display === 'granted'
  } catch {
    return false
  }
}

async function runSync() {
  const previous = readTrackedIds()
  const plan = buildReminderPlan(readDayTasks(), previous)

  if (plan.cancel.length > 0) {
    await LocalNotifications.cancel({ notifications: plan.cancel.map((id) => ({ id })) })
    plan.cancel.forEach((id) => scheduledThisRun.delete(id))
  }

  const pending = plan.schedule.filter((item) => scheduledThisRun.get(item.id) !== `${item.at}|${item.text}`)
  if (pending.length > 0 && (await canShowReminders({ ask: true }))) {
    if (!channelReady) {
      await LocalNotifications.createChannel({ id: CHANNEL_ID, name: 'Reminders', importance: 5, vibration: true })
      channelReady = true
    }
    await LocalNotifications.schedule({
      notifications: pending.map((item) => ({
        id: item.id,
        title: 'IRIS reminder',
        body: item.text,
        channelId: CHANNEL_ID,
        schedule: { at: new Date(item.at), allowWhileIdle: true },
      })),
    })
    pending.forEach((item) => scheduledThisRun.set(item.id, `${item.at}|${item.text}`))
  }

  const tracked = JSON.stringify(plan.tracked)
  if (tracked !== JSON.stringify(previous)) localStorage.setItem(TRACKED_KEY, tracked)
}

export function syncTaskReminders() {
  if (!Capacitor.isNativePlatform()) return Promise.resolve()
  queue = queue.then(() => secureDataReady).then(runSync).catch((e) => console.warn('[IRIS] Reminder sync failed:', e))
  return queue
}

export function addReminder(text, dueMs) {
  const task = createReminderTask(text, dueMs)
  localStorage.setItem(TASKS_KEY, JSON.stringify([task, ...readDayTasks()]))
  window.dispatchEvent(new CustomEvent(TASKS_CHANGED_EVENT))
  window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY'))
  return task
}
