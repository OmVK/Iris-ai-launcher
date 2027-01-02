export const NEEDS = {
  accessibility: 'Turn on the IRIS Accessibility Service in Android Settings > Accessibility, then ask again.',
  dnd: 'IRIS needs Do Not Disturb access. Allow it in Android settings, then ask again.',
  brightness: 'IRIS needs permission to change system settings. Allow it on the screen that opened, then ask again.',
  phone: 'IRIS needs the Phone permission. Allow it, then ask again.',
}

export function outcomeOf(result) {
  if (result === true) return { status: 'done', error: '' }
  if (!result) return { status: 'failed', error: '' }
  if (typeof result !== 'object') return { status: 'done', error: '' }
  const error = String(result.error || '')
  if (result.needsPermission || result.needsAccessibility) return { status: 'permission', error }
  const failed = result.success === false || result.launched === false || Boolean(error)
  return { status: failed ? 'failed' : 'done', error }
}

export function plainReason(error) {
  if (/device is locked/i.test(error)) return 'The phone is locked. Unlock it and ask again.'
  if (/only works in the android app/i.test(error)) return 'This only works in the Android app.'
  if (/cannot be changed right now/i.test(error)) return 'Android blocks this right now, often because of Do Not Disturb.'
  if (/not installed|launch intent|no clock app|cannot open|no default/i.test(error)) return 'No app on this phone could do it.'
  return 'Android did not accept it. Try again, or do it by hand.'
}

export function describeFailure(result, what, needs = '') {
  const { status, error } = outcomeOf(result)
  if (status === 'done') return ''
  return `Could not ${what}. ${status === 'permission' && needs ? needs : plainReason(error)}`
}

const badLabel = (status, what) => `${status === 'permission' ? 'Needs permission' : 'Failed'}: ${what}`.slice(0, 48)

export function createReport() {
  const logs = []
  const badges = []

  const note = (text, icon, label, extra = {}) => {
    logs.push(text)
    badges.push({ icon, label, ok: true, ...extra })
  }
  const fail = (text, icon, label, status = 'failed') => {
    logs.push(text)
    badges.push({ icon, label, ok: false, status })
  }
  const act = (result, { done, icon, label, what, needs, undo }) => {
    const { status } = outcomeOf(result)
    if (status === 'done') {
      note(done, icon, label, { status, ...(undo ? { undo } : {}) })
      return true
    }
    fail(describeFailure(result, what, needs), icon, badLabel(status, what), status)
    return false
  }
  const routine = (name, sentence, parts) => {
    const good = parts.filter((p) => outcomeOf(p.result).status === 'done')
    if (good.length === parts.length) logs.push(sentence)
    else if (good.length) logs.push(`${name} only partly ran. Done: ${good.map((p) => p.did).join(', ')}.`)
    else logs.push(`${name} did not run.`)
    for (const { result, icon, label, what, needs } of parts) {
      const { status } = outcomeOf(result)
      if (status === 'done') badges.push({ icon, label, ok: true, status })
      else fail(describeFailure(result, what, needs), icon, badLabel(status, what), status)
    }
  }
  return { logs, badges, note, fail, act, routine, didLaunchExternalApp: false }
}

const HEADER = '\n[REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS]:\n'
const ALL_DONE = 'IMPORTANT: These actions have ALREADY been physically executed on the user\'s Android phone. Confirm them in 1 brief, Siri-like sentence. Never claim you are a simulated AI without a physical screen.'
const SOME_FAILED = 'IMPORTANT: Not everything above happened. This overrides any rule that says these actions were executed. Say plainly what was not done, with the reason and next step given above. Confirm only the lines that say something was done. Never claim a failed action worked.'

export function buildActionResult(logs, badges, trailer = ALL_DONE) {
  if (!logs.length) return { handled: false, ok: false, reply: '', text: '', badges: [] }
  const ok = !badges.some((b) => b.status === 'failed' || b.status === 'permission')
  return {
    handled: true,
    ok,
    reply: logs.join('\n'),
    text: `${HEADER}${logs.map((l) => `- ${l}`).join('\n')}\n${ok ? trailer : SOME_FAILED}`,
    badges,
  }
}

const STARTED_RE = /^(?:opening|opened|playing|searching|starting|started)\b/i

export const isAppTaskStarted = (response) => STARTED_RE.test(String(response || '').trim())
