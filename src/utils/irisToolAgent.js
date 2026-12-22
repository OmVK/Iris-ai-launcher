import { searchRAG } from '../components/RagEngine'
import {
  replyToNotification,
  setDoNotDisturb,
  setVolumeLevel,
  setBrightness,
  setFlashlight,
  revokeVaultSession,
  launchApp
} from '../components/LauncherPlugin'
import { saveLongTermMemoryFact } from './memoryVault'
import { executeSkillMacro } from './skillMacros'
import { useAppStore } from '../stores/appStore'
import { useAppsStore } from '../stores/appsStore'

export const IRIS_TOOL_SCHEMAS = [
  {
    name: 'search_phone_data',
    description: 'Search the user\'s phone across saved files, voice notes, tasks, long-term memory vault, and recent notifications (e.g. find an OTP, note, reminder, or past message).',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords to search for (e.g. "HDFC OTP", "grocery", "Rahul")' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_recent_notifications',
    description: 'Read recent notifications on the user\'s phone, optionally filtered by app or sender name.',
    parameters: {
      type: 'object',
      properties: {
        filter: { type: 'string', description: 'Optional sender or app name filter (leave empty for latest 6)' },
      },
    },
  },
  {
    name: 'reply_to_notification',
    description: 'Send a direct inline reply to a recent chat notification (WhatsApp, Telegram, SMS, Instagram) without opening the app.',
    parameters: {
      type: 'object',
      properties: {
        sender: { type: 'string', description: 'Sender name or notification key to reply to' },
        message: { type: 'string', description: 'Exact reply text to send' },
      },
      required: ['sender', 'message'],
    },
  },
  {
    name: 'execute_device_action',
    description: 'Perform an Android OS action: open any app, search inside YouTube/Spotify/Maps/Amazon/Play Store/Chrome, send a WhatsApp message, toggle flashlight/Wi-Fi/Bluetooth, set timer/alarm/volume/brightness, or save a note.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Natural-language OS command (e.g. "open youtube and search lofi beats", "text Mom I reached safely on WhatsApp", "turn on flashlight")' },
      },
      required: ['command'],
    },
  },
  {
    name: 'remember_fact',
    description: 'Save an important personal fact, preference, or deadline into IRIS Long-Term Memory Vault.',
    parameters: {
      type: 'object',
      properties: {
        fact: { type: 'string', description: 'Concise personal fact to remember' },
      },
      required: ['fact'],
    },
  },
  {
    name: 'run_skill_macro',
    description: 'Run a user Skill Macro / multi-step routine by name (e.g. Focus, Drive, Cinema, Night, or any custom routine).',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the Skill Macro or routine to execute (e.g. "Focus", "Drive", "Night")' },
      },
      required: ['name'],
    },
  },
]

const AGENT_TRIGGER_RE = /\b(otp|notification|notifications|messages?|find|check|search|remind|note|notes|task|tasks|whatsapp|youtube|spotify|maps|reply|send|open|launch|turn on|turn off|flashlight|volume|brightness|remember|alarm|timer|call|macro|macros|routine|routines|focus mode|drive mode|cinema mode|night mode)\b/i

export function shouldUseToolAgent(prompt) {
  if (!prompt || typeof prompt !== 'string') return false
  return AGENT_TRIGGER_RE.test(prompt)
}

function emitSteps(steps) {
  try {
    window.dispatchEvent(new CustomEvent('iris-agent-steps', { detail: { steps } }))
  } catch {
    // ignore event errors
  }
}

function loadNotificationArchive() {
  try {
    const raw = localStorage.getItem('iris_notif_archive_v1')
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

async function runToolCall(name, args = {}, executeDeviceIntentFn) {
  if (name === 'search_phone_data') {
    const hits = searchRAG(args.query || '', 6)
    if (hits.length === 0) return { found: false, results: [] }
    return {
      found: true,
      results: hits.map(h => ({ source: h.source, name: h.name, snippet: h.snippet })),
    }
  }

  if (name === 'get_recent_notifications') {
    const all = loadNotificationArchive()
    const filter = (args.filter || '').trim().toLowerCase()
    const matched = filter
      ? all.filter(n =>
          (n?.title || '').toLowerCase().includes(filter) ||
          (n?.appName || '').toLowerCase().includes(filter) ||
          (n?.text || '').toLowerCase().includes(filter))
      : all
    return {
      count: matched.length,
      notifications: matched.slice(0, 6).map(n => ({
        key: n.key || n.id || n.packageName,
        app: n.appName || n.packageName,
        sender: n.title || '',
        text: n.text || '',
        canReply: Boolean(n.canReply),
      })),
    }
  }

  if (name === 'reply_to_notification') {
    const senderQ = (args.sender || '').trim().toLowerCase()
    const all = loadNotificationArchive()
    const match = all.find(n =>
      (n?.key || '').toLowerCase() === senderQ ||
      (n?.title || '').toLowerCase().includes(senderQ) ||
      (n?.appName || '').toLowerCase().includes(senderQ))
    const targetKey = match?.key || match?.id || match?.packageName || args.sender
    try {
      const res = await replyToNotification(targetKey, args.message || '')
      return { sent: Boolean(res?.success || res?.sent), to: match?.title || args.sender }
    } catch (e) {
      return { sent: false, error: e?.message || 'Reply failed' }
    }
  }

  if (name === 'execute_device_action') {
    if (typeof executeDeviceIntentFn !== 'function') {
      return { ok: false, error: 'Device executor unavailable' }
    }
    const res = await executeDeviceIntentFn(args.command || '')
    return res?.handled ? { ok: true, result: res.reply || 'Done' } : { ok: false, result: 'No matching device action' }
  }

  if (name === 'remember_fact') {
    const fact = (args.fact || '').trim()
    if (!fact) return { saved: false }
    saveLongTermMemoryFact(fact)
    return { saved: true, fact }
  }

  if (name === 'run_skill_macro') {
    const res = await executeSkillMacro(args.name || '', {
      setDoNotDisturb,
      setVolumeLevel,
      setBrightness,
      setFlashlight,
      installedApps: useAppsStore.getState().installedApps || [],
      lockVault: async () => {
        await revokeVaultSession()
        useAppStore.getState().setIsVaultUnlocked(false)
        useAppStore.getState().setShowVaultExplorer(false)
      },
      launchApp
    })
    return res
  }

  return { error: `Unknown tool: ${name}` }
}

export async function runGeminiToolAgent({ apiKey, model, systemPrompt, userPrompt, executeDeviceIntentFn }) {
  if (!apiKey || !model) return null
  const steps = []
  const contents = [{ role: 'user', parts: [{ text: userPrompt }] }]
  const tools = [{ functionDeclarations: IRIS_TOOL_SCHEMAS }]

  for (let round = 0; round < 3; round++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          tools,
          generationConfig: { temperature: 0.4, maxOutputTokens: 320 },
        }),
      }
    )
    if (!res.ok) return null
    const data = await res.json()
    const parts = data?.candidates?.[0]?.content?.parts || []
    const fnCallPart = parts.find(p => p.functionCall)

    if (!fnCallPart) {
      const text = parts.map(p => p.text || '').join('').trim()
      if (steps.length > 0) setTimeout(() => emitSteps([]), 2500)
      return text || null
    }

    const { name, args } = fnCallPart.functionCall
    steps.push(`⚡ ${name.replace(/_/g, ' ')}`)
    emitSteps([...steps])

    contents.push({ role: 'model', parts: [fnCallPart] })
    const toolResult = await runToolCall(name, args || {}, executeDeviceIntentFn)
    contents.push({
      role: 'user',
      parts: [{ functionResponse: { name, response: toolResult } }],
    })
  }

  setTimeout(() => emitSteps([]), 2500)
  return null
}

export async function runGroqToolAgent({ apiKey, model, systemPrompt, userPrompt, executeDeviceIntentFn }) {
  if (!apiKey || !model) return null
  const steps = []
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]
  const tools = IRIS_TOOL_SCHEMAS.map(t => ({ type: 'function', function: t }))

  for (let round = 0; round < 3; round++) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        model,
        messages,
        tools,
        tool_choice: 'auto',
        temperature: 0.4,
        max_tokens: 320,
      }),
    })
    if (!res.ok) return null
    const data = await res.json()
    const msg = data?.choices?.[0]?.message
    if (!msg) return null

    if (!Array.isArray(msg.tool_calls) || msg.tool_calls.length === 0) {
      if (steps.length > 0) setTimeout(() => emitSteps([]), 2500)
      return (msg.content || '').trim() || null
    }

    messages.push(msg)
    for (const tc of msg.tool_calls.slice(0, 2)) {
      const fnName = tc?.function?.name
      let parsedArgs = {}
      try { parsedArgs = JSON.parse(tc?.function?.arguments || '{}') } catch {}
      steps.push(`⚡ ${String(fnName || 'tool').replace(/_/g, ' ')}`)
      emitSteps([...steps])
      const result = await runToolCall(fnName, parsedArgs, executeDeviceIntentFn)
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(result),
      })
    }
  }

  setTimeout(() => emitSteps([]), 2500)
  return null
}
