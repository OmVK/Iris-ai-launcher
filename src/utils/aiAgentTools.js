import { executeAutonomousTask, setBrightness, setFlashlight, setVolumeLevel, toggleDND } from '../components/LauncherPlugin'
import { useAssistantStore } from '../stores/assistantStore'
import { addReminder } from './reminderScheduler'
import { parseReminderRequest } from './taskReminders'
import { queryIrisAI } from './aiQueryBridge'
import { normalizeSpokenNumbers, splitIntoSequentialSteps } from './aiAgentTextUtils'
import { buildActionResult, createReport, isAppTaskStarted, outcomeOf } from './actionOutcome'
import { currentContext, deviceLevels, getLastAgentContext, updateLastAgentReply } from './agentContext'
import { runDeviceStep, runGestureStep, runRoutineStep, typeText } from './agentControls'
import { runOpenStep, runSplitScreenStep, runWebLinkStep, stopAtLockedTask } from './agentLaunch'
import { runLookup } from './agentLookups'
import { runCallStep, runMessageStep } from './agentMessages'
import { runVaultStep, undoSaved } from './agentVault'
import { looksLikeAppTask, planCommand, separatePastedText, stripPoliteness } from './commandIntent'

export { normalizeSpokenNumbers, splitIntoSequentialSteps, updateLastAgentReply, getLastAgentContext }

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function emitStepProgress(steps) {
  try {
    window.dispatchEvent(new CustomEvent('iris-agent-steps', { detail: { steps: [...steps] } }))
  } catch {}
}

const UNDO_DEVICE = {
  brightness: (prev) => setBrightness(typeof prev === 'number' ? prev : 50),
  volume: (prev) => setVolumeLevel(typeof prev === 'number' ? prev : 50, 'music'),
  flashlight: (prev) => setFlashlight(Boolean(prev)),
  dnd: (prev) => toggleDND(Boolean(prev)),
}

async function undoDevice({ type, prev }) {
  const name = { brightness: 'brightness', volume: 'volume', flashlight: 'flashlight', dnd: 'Do Not Disturb' }[type]
  if (outcomeOf(await UNDO_DEVICE[type](prev)).status !== 'done') return { ok: false, msg: `Could not undo the ${name} change. Change it by hand.` }
  if (type === 'flashlight' || type === 'dnd') return { ok: true, msg: `Reverted ${name} ${prev ? 'ON' : 'OFF'}.` }
  const level = typeof prev === 'number' ? prev : 50
  deviceLevels[type === 'volume' ? 'lastVolume' : 'lastBrightness'] = level
  return { ok: true, msg: `Reverted ${name} to ${level}%.` }
}

if (typeof window !== 'undefined' && !window.__irisUndoListenerAttached) {
  window.__irisUndoListenerAttached = true
  window.addEventListener('iris-agent-undo', async (e) => {
    const undo = e?.detail?.undo
    if (!undo?.type) return
    let result = { ok: false, msg: 'Could not undo that.' }
    try {
      result = UNDO_DEVICE[undo.type] ? await undoDevice(undo) : { ok: true, msg: undoSaved(undo) }
    } catch {}
    useAssistantStore.getState().setActiveAiResponse(result.msg)
    emitStepProgress([{ icon: 'undo', label: result.ok ? '↺ Undone' : 'Undo failed', ok: result.ok }])
  })
}

function saveReminder({ text, dueMs }, report) {
  const when = new Date(dueMs).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
  try {
    addReminder(text, dueMs)
    report.note(`Saved reminder "${text}" for ${when}.`, 'notifications_active', `Reminder ${when}`, { status: 'done' })
  } catch {
    report.fail(`Could not save the reminder "${text}". Try again.`, 'notifications_active', 'Failed: save reminder')
  }
}

async function runTypingStep(text, report) {
  const direct = text.match(/^(?:type|enter|input|insert|write(?=\s+["']))\s+["']?(.+?)["']?(?:\s+(?:in|into)\s+(?:the\s+)?(?:screen|input|app))?$/i)
  if (direct) {
    await typeText(direct[1].trim(), report, { done: 'Typed into', icon: 'keyboard', label: `Typed "${direct[1].trim().slice(0, 14)}"` })
    return true
  }
  const polish = text.match(/^(?:write\s+(professionally|casually|politely)|polish(?:\s+this)?|dictate\s+in\s+([a-z]+)|translate\s+to\s+([a-z]+)(?:\s+and\s+type)?)[:\s]+(.+)$/i)
  if (!polish) return false
  const tone = polish[1]?.toLowerCase()
  const lang = (polish[2] || polish[3] || '').trim()
  const draft = polish[4].trim()
  let answer = ''
  try {
    const reply = await queryIrisAI(lang
      ? `Translate the following message into natural ${lang}. Return ONLY the translated text with no quotes or explanation: "${draft}"`
      : `Rewrite the following message so it sounds ${tone || 'clear, polished, and well-written'}. Remove verbal filler. Return ONLY the rewritten message with no quotes or explanation: "${draft}"`)
    if (typeof reply === 'string' && !reply.startsWith('Error')) answer = reply.trim().replace(/^["']|["']$/g, '')
  } catch {}
  if (!answer) {
    report.fail(`Could not ${lang ? `translate to ${lang}` : 'polish the message'}. The AI did not answer, so nothing was typed.`, lang ? 'translate' : 'auto_fix_high', 'AI did not answer')
    return true
  }
  await typeText(answer, report, lang
    ? { done: `Translated to ${lang} and typed into`, icon: 'translate', label: `Typed in ${lang}` }
    : { done: 'Polished the message and typed it into', icon: 'auto_fix_high', label: 'Polished & Typed' })
  return true
}

async function runActionStep(text, report, context) {
  const step = { text, lower: text.toLowerCase().trim() }

  if (/\bremind\s+me\b/.test(step.lower) && /^(?:remind|in|at|today|tomorrow|tonight)\b/.test(step.lower)) {
    const reminder = parseReminderRequest(text)
    if (reminder) saveReminder(reminder, report)
    else report.fail('No reminder was set because no time was given. Ask the user when to remind them.', 'notifications_active', 'Reminder needs a time')
    return
  }
  const wait = step.lower.match(/^(?:wait|pause|delay|sleep)\s+(?:for\s+)?(\d{1,2})\s*(?:seconds?|secs?|s)\b/)
  if (wait) {
    const secs = Math.min(15, Math.max(1, parseInt(wait[1], 10)))
    await delay(secs * 1000)
    report.note(`Waited ${secs} seconds.`, 'hourglass_empty', `Waited ${secs}s`)
    return
  }

  for (const run of [runRoutineStep, runVaultStep, runMessageStep, runGestureStep, runSplitScreenStep, runDeviceStep, runCallStep, runWebLinkStep]) {
    if (await run(step, report, context)) return
  }
  if (await runTypingStep(text, report)) return
  await runLookup(text, report)
  if (report.logs.length === 0) await runOpenStep(step, report, context)
}

const DONE_TRAILER = 'IMPORTANT: Confirm this concisely, exactly as written. Do not claim a message was sent unless the line says so.'

const single = (report, onProgress, trailer = DONE_TRAILER) => {
  emitStepProgress(report.badges)
  if (typeof onProgress === 'function') onProgress([...report.badges])
  return buildActionResult(report.logs, report.badges, trailer)
}

const readMacros = () => {
  try { return JSON.parse(localStorage.getItem('iris_custom_macros') || '{}') || {} } catch { return {} }
}

function saveMacros(macros) {
  try {
    localStorage.setItem('iris_custom_macros', JSON.stringify(macros))
    return true
  } catch {
    return false
  }
}

function runMacroCommand(text, report) {
  const create = text.match(/^(?:when\s+i\s+say|create\s+(?:a\s+)?(?:custom\s+|quick\s+)?command(?:\s+called)?)\s+["']?([a-z0-9\s]{2,28}?)["']?\s*(?:,|to|that|do|run)\s+(.+)$/i)
  if (create) {
    const trigger = create[1].trim().toLowerCase()
    const actions = create[2].trim()
    report.act(saveMacros({ ...readMacros(), [trigger]: actions }), { done: `Saved custom Quick Command "${trigger}": whenever you say "${trigger}", IRIS will execute "${actions}".`, icon: 'auto_fix_high', label: `Macro Saved: "${trigger}"`, what: 'save the Quick Command' })
    return true
  }
  if (/^(?:list\s+(?:my\s+)?(?:custom|quick)\s+commands|what\s+are\s+my\s+(?:custom|quick)\s+commands)\??$/i.test(text)) {
    const macros = readMacros()
    const keys = Object.keys(macros)
    const list = keys.length > 0
      ? keys.map((k) => `"${k}" -> ${macros[k]}`).join(' | ')
      : 'You have no custom Quick Commands saved yet. Say "When I say Gym Time, set volume to 80% and open Spotify" to create one.'
    report.note(`Custom Quick Commands (${keys.length}): ${list}`, 'list', `${keys.length} Quick Commands`)
    return true
  }
  const remove = text.match(/^(?:delete|remove)\s+(?:custom|quick)\s+command\s+["']?([a-z0-9\s]{2,28}?)["']?$/i)
  if (!remove) return false
  const trigger = remove[1].trim().toLowerCase()
  const { [trigger]: known, ...rest } = readMacros()
  if (!known) report.fail(`There is no Quick Command called "${trigger}", so nothing was deleted.`, 'delete', 'No such command')
  else report.act(saveMacros(rest), { done: `Deleted custom Quick Command "${trigger}".`, icon: 'delete', label: `Removed "${trigger}"`, what: 'delete the Quick Command' })
  return true
}

async function runAppTask(command, report) {
  if (!looksLikeAppTask(command)) return false
  if (stopAtLockedTask(report, command)) return true
  const result = await executeAutonomousTask(command)
  if (!result?.handled) return false
  const message = result.response || 'The app task did not say what happened.'
  if (result.refused !== true && result.success !== false && isAppTaskStarted(message)) report.note(message, 'bolt', message.slice(0, 32), { status: 'done' })
  else report.fail(message, 'block', message.slice(0, 32))
  return true
}

function scheduleLater(text, report) {
  const match = text.match(/^(?:in|after)\s+(\d{1,3})\s*(seconds?|secs?|minutes?|mins?)\s*[,:]?\s+(.+)$/i)
  if (!match || /^remind\s+me\b/i.test(match[3])) return false
  const amount = parseInt(match[1], 10)
  const unit = match[2].toLowerCase()
  const actions = match[3].trim()
  const delayMs = unit.startsWith('m') ? amount * 60000 : amount * 1000
  const tid = setTimeout(() => {
    runDeviceIntent(actions).catch(() => {})
  }, delayMs)
  try {
    window.dispatchEvent(new CustomEvent('iris-now-bar-timer', { detail: { label: actions.slice(0, 22), endsAt: Date.now() + delayMs } }))
    const onCancel = () => {
      clearTimeout(tid)
      window.removeEventListener('iris-now-bar-cancel', onCancel)
    }
    window.addEventListener('iris-now-bar-cancel', onCancel)
  } catch {}
  report.note(`Scheduled task in ${amount} ${unit}: "${actions}".`, 'schedule', `Scheduled in ${amount}${unit.startsWith('m') ? 'm' : 's'}`, { status: 'done' })
  return true
}

const SCHEDULED_TRAILER = 'IMPORTANT: Confirm that this task has been scheduled and will execute automatically. It has not run yet.'

export async function runDeviceIntent(prompt, onProgress) {
  const none = buildActionResult([], [])
  if (!prompt || typeof prompt !== 'string') return none
  const context = currentContext()
  const report = createReport()
  const typed = normalizeSpokenNumbers(stripPoliteness(separatePastedText(prompt).own))

  if (/^what\s+are\s+my\s+(?:custom|quick)\s+commands\b/i.test(typed) && runMacroCommand(typed, report)) return single(report, onProgress)
  const macro = readMacros()[typed.toLowerCase().replace(/[.,!?]+$/g, '').trim()]
  const plan = planCommand(macro || normalizeSpokenNumbers(prompt))
  if (plan.kind === 'none') return none

  if (plan.kind === 'command') {
    const command = plan.text
    if (runMacroCommand(command, report)) return single(report, onProgress)
    if (await runAppTask(command, report)) return single(report, onProgress)
    const reminder = parseReminderRequest(command)
    if (reminder?.coversWholeInput && /^(?:(?:in|at|today|tomorrow|tonight)\b.{1,40}?\b)?remind\s+me\b/i.test(command)) {
      saveReminder(reminder, report)
      return single(report, onProgress)
    }
    if (scheduleLater(command, report)) return single(report, onProgress, SCHEDULED_TRAILER)
  }

  const allLogs = []
  const allBadges = []
  for (const [i, step] of plan.steps.entries()) {
    const stepReport = createReport()
    try {
      if (step.kind === 'action') await runActionStep(step.text, stepReport, context)
      else await runLookup(step.text, stepReport)
    } catch (e) {
      console.warn('[aiAgentTools] Error executing device intent step:', e)
      stepReport.fail(`Could not finish "${step.text.slice(0, 60)}". Something went wrong inside IRIS. Try again.`, 'error_outline', 'Step failed')
    }
    allLogs.push(...stepReport.logs)
    if (stepReport.badges.length > 0) {
      allBadges.push(...stepReport.badges)
      emitStepProgress(allBadges)
      if (typeof onProgress === 'function') onProgress([...allBadges])
    }
    if (i < plan.steps.length - 1) {
      if (stepReport.didLaunchExternalApp) await delay(1400)
      else if (stepReport.logs.length > 0) await delay(350)
    }
  }
  if (allLogs.length > 0) {
    context.lastAction = allLogs.join(' ')
    context.updatedAt = Date.now()
  }
  return buildActionResult(allLogs, allBadges)
}

export async function executeDeviceAgentIntent(prompt, onProgress) {
  return (await runDeviceIntent(prompt, onProgress)).text
}
