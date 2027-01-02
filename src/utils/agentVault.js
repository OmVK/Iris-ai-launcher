import { getScreenContext } from '../components/LauncherPlugin'
import { NEEDS } from './actionOutcome'
import { isPrivateChat } from './agentContext'
import { nameWords } from './contactMatch'

const MEMORIES = 'iris_memory_vault'
const NOTES = 'iris_voice_notes'
const TASKS = 'iris_day_tasks'

const load = (key) => JSON.parse(localStorage.getItem(key) || '[]')
const store = (key, list) => localStorage.setItem(key, JSON.stringify(list))
const addTo = (key, item, max) => store(key, [item, ...load(key)].slice(0, max))

export const PRIVATE_REPLY = 'Nothing was saved. This is a private chat, and nothing is saved in a private chat. Leave Incognito and ask again.'

function refusePrivate(report) {
  if (!isPrivateChat()) return false
  report.fail(PRIVATE_REPLY, 'visibility_off', 'Private: not saved')
  return true
}

function save(report, { key, item, max, done, icon, label, what, undo }) {
  try {
    addTo(key, item, max)
    if (key === TASKS) window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY'))
    report.note(done, icon, label, { status: 'done', ...(undo ? { undo } : {}) })
  } catch {
    report.fail(`Could not ${what}. The phone's storage for IRIS may be full.`, icon, `Failed: ${what}`)
  }
}

const noteItem = (text, id) => ({ id, text, timestamp: new Date().toLocaleString() })

function forget(rawTarget, report) {
  const target = rawTarget.trim()
  try {
    const mems = load(MEMORIES)
    if (/^(?:everything|all\s+memories)$/i.test(target)) {
      store(MEMORIES, [])
      report.note('Cleared all items from your Personal Memory Vault.', 'delete_sweep', 'Memories Cleared', { status: 'done' })
      return
    }
    const wanted = nameWords(target.replace(/^(?:my|the|a|an)\s+/i, '')).join(' ')
    const kept = mems.filter((m) => !wanted || !` ${nameWords(m.text).join(' ')} `.includes(` ${wanted} `))
    if (kept.length === mems.length) {
      report.fail(`Nothing was removed. No saved memory mentions "${target}".`, 'psychology_alt', 'No matching memory')
      return
    }
    store(MEMORIES, kept)
    report.note(`Removed matching memory ("${target}").`, 'psychology_alt', 'Memory Forgotten', { status: 'done' })
  } catch {
    report.fail('Could not change your saved memories. Try again.', 'psychology_alt', 'Failed: forget memory')
  }
}

async function saveClipboard(lower, report) {
  let text = ''
  try {
    text = (await navigator.clipboard.readText())?.trim() || ''
  } catch {
    report.fail('Could not read the clipboard. Open IRIS and ask again.', 'content_paste_off', 'Clipboard Not Readable')
    return
  }
  if (!text) {
    report.fail('Clipboard is currently empty.', 'content_paste_off', 'Clipboard Empty')
  } else if (/^open\b/.test(lower)) {
    if (!/^https?:\/\//i.test(text)) {
      report.fail('The copied text is not a link, so nothing was opened.', 'link_off', 'No Link Copied')
      return
    }
    window.open(text, '_system')
    report.note(`Opened copied link: ${text}`, 'open_in_new', 'Opened Link')
    report.didLaunchExternalApp = true
  } else if (!refusePrivate(report)) {
    save(report, { key: NOTES, item: noteItem(text, Date.now()), done: `Saved clipboard to notes: "${text.slice(0, 60)}".`, icon: 'content_paste', label: 'Clipboard Saved', what: 'save the clipboard' })
  }
}

async function rememberScreen(report) {
  if (refusePrivate(report)) return
  const screen = await getScreenContext().catch(() => null)
  if (!screen?.success || !Array.isArray(screen.texts) || screen.texts.length === 0) {
    report.fail(`Could not read the screen. ${NEEDS.accessibility}`, 'visibility_off', 'Needs Accessibility', 'permission')
    return
  }
  if (refusePrivate(report)) return
  const appLabel = screen.appName || screen.packageName || 'Screen'
  const snippet = screen.texts.slice(0, 8).join(' • ').slice(0, 220)
  const id = Date.now()
  save(report, {
    key: MEMORIES, max: 100, item: noteItem(`[${appLabel}] ${snippet}`, id),
    done: `Captured ${appLabel} screen into your Knox Memory Vault: "${snippet.slice(0, 90)}..."`,
    icon: 'screenshot_monitor', label: `Saved ${appLabel} Screen ↺`, what: 'save this screen', undo: { type: 'memory', id },
  })
}

export async function runVaultStep({ text, lower }, report, context) {
  const lastReply = context.lastReplyText
  if (/^(?:save\s+(?:that|this|it)\s+(?:as\s+a\s+note|to\s+notes)|note\s+that)$/.test(lower)) {
    if (!lastReply) report.fail('There is no earlier answer to save yet.', 'sticky_note_2', 'Nothing to save')
    else if (!refusePrivate(report)) save(report, { key: NOTES, item: noteItem(lastReply, Date.now()), done: `Saved previous response to IRIS Notes: "${lastReply.slice(0, 80)}".`, icon: 'sticky_note_2', label: 'Saved to Notes', what: 'save the note' })
    return true
  }
  if (/^(?:add\s+(?:that|this|it)\s+to\s+(?:my\s+)?tasks|make\s+that\s+a\s+task)$/.test(lower)) {
    if (!lastReply) report.fail('There is no earlier answer to add yet.', 'task_alt', 'Nothing to add')
    else if (!refusePrivate(report)) save(report, { key: TASKS, item: { id: Date.now(), text: lastReply.slice(0, 120), completed: false }, done: 'Added previous response to Day Tasks.', icon: 'task_alt', label: 'Added to Tasks', what: 'add the task' })
    return true
  }
  if (/^(?:remember\s+this\s+screen|save\s+this\s+screen|snap\s+(?:this\s+screen\s+)?to\s+memory|memorize\s+this\s+screen)$/.test(lower)) {
    await rememberScreen(report)
    return true
  }

  const remember = text.match(/^(?:remember\s+(?:that\s+)?|memorize\s+(?:that\s+)?|save\s+to\s+memory[:\s]+)(.+)$/i)
  if (remember && !/\bto\s+(?:call|buy|pay|email|text|send|clean|take)\b/i.test(remember[1])) {
    if (refusePrivate(report)) return true
    const fact = remember[1].trim().replace(/[.]+$/, '')
    const id = Date.now()
    save(report, { key: MEMORIES, max: 100, item: noteItem(fact, id), done: `Locked in encrypted memory: "${fact}".`, icon: 'psychology', label: 'Memory Saved ↺', what: 'save the memory', undo: { type: 'memory', id } })
    return true
  }

  const forgetMatch = text.match(/^(?:forget\s+(?:that\s+|about\s+)?|delete\s+memory\s+)(.+)$/i)
  if (forgetMatch) {
    forget(forgetMatch[1], report)
    return true
  }

  const note = text.match(/^(?:(?:take|save|create|add|make)\s+(?:a\s+|an\s+)?note|note\s+to\s+self)[:\s]+(.+)$/i)
  if (note) {
    if (refusePrivate(report)) return true
    const id = Date.now()
    save(report, { key: NOTES, item: noteItem(note[1].trim(), id), done: `Saved note: "${note[1].trim()}".`, icon: 'sticky_note_2', label: 'Note Saved ↺', what: 'save the note', undo: { type: 'note', id } })
    return true
  }

  const task = text.match(/^(?:(?:add|create|make)\s+(?:a\s+)?task|add\s+to\s+(?:my\s+)?to-?do(?:\s+list)?)[:\s]+(.+)$/i)
  if (task) {
    const id = Date.now()
    save(report, { key: TASKS, item: { id, text: task[1].trim(), completed: false }, done: `Added task: "${task[1].trim()}".`, icon: 'task_alt', label: 'Task Added ↺', what: 'add the task', undo: { type: 'task', id } })
    return true
  }

  if (/^(?:save\s+(?:my\s+)?clipboard|save\s+what\s+i\s+copied|open\s+(?:the\s+)?(?:copied|clipboard)\s+link)\b/.test(lower)) {
    await saveClipboard(lower, report)
    return true
  }
  return false
}

export function undoSaved(undo) {
  const [key, done] = { note: [NOTES, 'Removed saved note.'], task: [TASKS, 'Removed added task.'], memory: [MEMORIES, 'Removed saved memory.'] }[undo.type]
  store(key, load(key).filter((item) => item.id !== undo.id))
  if (undo.type === 'task') window.dispatchEvent(new CustomEvent('TASKS_SYNCED_GLOBALLY'))
  if (undo.type === 'memory' && undo.fact) {
    store('iris_long_term_memory_v1', load('iris_long_term_memory_v1').filter((f) => f !== undo.fact))
  }
  return done
}
