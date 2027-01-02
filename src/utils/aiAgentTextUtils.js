export function parseAlarmTime(timeStr) {
  if (!timeStr) return null
  const clean = timeStr.toLowerCase().replace(/\./g, '').trim()
  const isPM = clean.includes('pm') || clean.includes('evening') || clean.includes('night') || clean.includes('afternoon')
  const isAM = clean.includes('am') || clean.includes('morning')
  const digits = clean.replace(/[^0-9:]/g, '')
  let hour = 8
  let min = 0
  if (digits.includes(':')) {
    const parts = digits.split(':')
    hour = parseInt(parts[0], 10)
    min = parseInt(parts[1], 10) || 0
  } else if (digits.length > 0) {
    if (digits.length <= 2) {
      hour = parseInt(digits, 10)
    } else if (digits.length === 3) {
      hour = parseInt(digits.slice(0, 1), 10)
      min = parseInt(digits.slice(1), 10)
    } else if (digits.length === 4) {
      hour = parseInt(digits.slice(0, 2), 10)
      min = parseInt(digits.slice(2), 10)
    }
  } else {
    return null
  }
  if (isPM && hour < 12) hour += 12
  if (isAM && hour === 12) hour = 0
  if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
    return { hour, min }
  }
  return null
}

const SPOKEN_NUMBER_WORDS = {
  'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4',
  'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9',
  'ten': '10', 'eleven': '11', 'twelve': '12', 'fifteen': '15',
  'twenty': '20', 'twenty-five': '25', 'thirty': '30', 'forty': '40',
  'forty-five': '45', 'fifty': '50', 'sixty': '60', 'seventy': '70',
  'seventy-five': '75', 'eighty': '80', 'ninety': '90', 'hundred': '100',
}

export function normalizeSpokenNumbers(text) {
  if (!text) return ''
  let out = text
    .replace(/\b(?:one\s+hundred|a\s+hundred|max(?:imum)?|full)\s*(?:percent|%)\b/gi, '100%')
    .replace(/\bhalf\s*(?:percent|%|brightness|volume)?\b/gi, (m) => (m.toLowerCase().includes('brightness') ? 'brightness to 50%' : m.toLowerCase().includes('volume') ? 'volume to 50%' : '50%'))
    .replace(/\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+(?:five)\b/gi, (m) => {
      const tens = m.split(/\s+/)[0].toLowerCase()
      const base = parseInt(SPOKEN_NUMBER_WORDS[tens] || '50', 10)
      return String(base + 5)
    })
  for (const [word, digit] of Object.entries(SPOKEN_NUMBER_WORDS)) {
    out = out.replace(new RegExp(`\\b${word}\\b(?=\\s*(?:%|percent|seconds?|secs?|minutes?|mins?|hours?|hrs?))`, 'gi'), digit)
  }
  return out
}

export function levenshteinDistance(a, b) {
  if (!a || !b) return Math.max(a?.length || 0, b?.length || 0)
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 0; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    }
  }
  return dp[a.length][b.length]
}

export function findBestInstalledApp(target, apps) {
  if (!target || !Array.isArray(apps) || apps.length === 0) return null
  const cleanTarget = target.toLowerCase().trim()
  const compactTarget = cleanTarget.replace(/[^a-z0-9]/g, '')
  if (!compactTarget) return null

  const exact = apps.find((a) => a.label?.toLowerCase() === cleanTarget || a.label?.toLowerCase().replace(/[^a-z0-9]/g, '') === compactTarget)
  if (exact) return exact

  const starts = apps.find((a) => a.label?.toLowerCase().startsWith(cleanTarget) || a.label?.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(compactTarget))
  if (starts) return starts

  const partial = apps.find((a) => {
    const lbl = a.label?.toLowerCase() || ''
    const compactLbl = lbl.replace(/[^a-z0-9]/g, '')
    if (compactLbl.length < 3) return false
    if (compactTarget.length >= 3 && (lbl.includes(cleanTarget) || compactLbl.includes(compactTarget))) return true
    const extraWords = cleanTarget.split(/\s+/).length - lbl.trim().split(/\s+/).length
    return extraWords <= 2 && ` ${cleanTarget} `.includes(` ${lbl.trim()} `)
  })
  if (partial) return partial

  let bestApp = null
  let bestDist = 3
  for (const app of apps) {
    const compactLbl = (app.label || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    if (compactLbl.length < 3) continue
    const dist = levenshteinDistance(compactTarget, compactLbl)
    const maxAllowed = compactTarget.length >= 6 ? 2 : 1
    if (dist <= maxAllowed && dist < bestDist) {
      bestDist = dist
      bestApp = app
    }
  }
  return bestApp
}

const ACTION_START_LOOKAHEAD = '(?:open|launch|start|run|take|capture|turn|switch|set|enable|disable|activate|deactivate|toggle|call|dial|phone|ring|text|sms|message|whatsapp|send|play|pause|resume|stop|skip|next|previous|mute|unmute|silent|vibrate|boost|clear|free|optimize|clean|lock|wait|sleep|delay|remind|add|save|create|note|read|check|show|search|google|navigate|directions|go|back|home|close|pull|expand|brighter|dimmer|darker|louder|quieter|tap|click|press|type|enter)'

export function splitIntoSequentialSteps(cleanedPrompt) {
  if (!cleanedPrompt) return []
  if (/\b(?:in\s+split\s*screen|side\s+by\s+side|split\s*screen\s+.+\s+(?:and|with)\s+|as\s+.+\s+pair)\b/i.test(cleanedPrompt)) {
    return [cleanedPrompt.trim()]
  }
  const normalized = cleanedPrompt
    .replace(/\s+(?:and\s+then|then|after\s+that|afterwards|followed\s+by)\s+/gi, ' ||STEP|| ')
    .replace(new RegExp(`\\s+next\\s+(?=${ACTION_START_LOOKAHEAD}\\b)`, 'gi'), ' ||STEP|| ')
    .replace(new RegExp(`(?:,\\s*(?:and\\s+)?|\\s+and\\s+|\\s+also\\s+)(?=${ACTION_START_LOOKAHEAD}\\b)`, 'gi'), ' ||STEP|| ')
    .replace(new RegExp(`\\s+(?=take\\s+a?\\s*screenshot\\b|capture\\s+screen\\b|open\\s+[a-z0-9]+\\b|wait\\s+\\d+\\s*(?:second|sec|s)\\b)`, 'gi'), () => {
      return ' ||STEP|| '
    })

  return normalized
    .split('||STEP||')
    .map((s) => s.trim().replace(/^[,.!?;:]|[,.!?;:]$/g, '').trim())
    .filter((s) => s.length >= 2)
}
