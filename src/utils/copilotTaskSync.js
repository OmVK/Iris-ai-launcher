export function normalizeCopilotSavedTask(rawEntry, nowMs = Date.now(), index = 0) {
  const id = `copilot_${nowMs}_${index}`
  if (rawEntry && typeof rawEntry === 'object') {
    const out = {
      id,
      text: String(rawEntry.text || '').slice(0, 160),
      done: false,
      time: typeof rawEntry.time === 'string' ? rawEntry.time : ''
    }
    if (typeof rawEntry.rawTime === 'string' && rawEntry.rawTime) {
      out.rawTime = rawEntry.rawTime
    }
    return out
  }

  const str = String(rawEntry ?? '').trim()
  if (str.startsWith('{') && str.endsWith('}')) {
    try {
      const parsed = JSON.parse(str)
      if (parsed && typeof parsed === 'object' && parsed.text) {
        const out = {
          id,
          text: String(parsed.text).slice(0, 160),
          done: false,
          time: typeof parsed.time === 'string' ? parsed.time : ''
        }
        if (typeof parsed.rawTime === 'string' && parsed.rawTime) {
          out.rawTime = parsed.rawTime
        }
        return out
      }
    } catch {}
  }

  return {
    id,
    text: str.slice(0, 160),
    done: false,
    time: ''
  }
}
