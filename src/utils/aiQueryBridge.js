import { formatClock } from './clockFormat'
import { useAIStore } from '../stores/aiStore'
import { useAssistantStore } from '../stores/assistantStore'
import { SecureStorage } from './secureStorage'
import { GenAI } from '../components/GenAIPlugin'
import { getBackendPriorityChain } from './AIProviderManager'
import { CHAT_URLS, activeModel, authHeaders, buildGeminiPayload, extractGeminiPartsText, refreshModels, requestAI } from './modelResolver'
import { stripThinking } from './modelCatalog'
import { pickFailure } from './aiErrors'
import { isNanoOnly } from './backendChain'
import { askNano, withNanoNotes } from './nanoClient'
import { buildNanoSystem } from './nanoPrompt'
import { getAIConfig } from '../components/LauncherPlugin'
import { runDeviceIntent } from './aiAgentTools'
import { chatKeyOf } from './chatRuns'
import { hasPastedText } from './commandIntent'
import { shouldUseToolAgent, runGeminiToolAgent, runGroqToolAgent } from './irisToolAgent'
import {
  buildMemoryPromptBlock,
  getLongTermMemories,
  getRollingConversationHistory,
  appendConversationTurn,
  stripMemoryTags,
} from './memoryVault'

const SEARCH_TRIGGER_PATTERNS = [
  /\b(?:who|what|where|when|why|how|latest|news|today|price|score|current|update|tell me about|explain|search|look up|president|minister|flavor|taste|science|weather|population|capital)\b/i
]

const PERSONA_VOICE_DIRECTIVES = {
  CHAT: 'Answer naturally, warmly, and conversationally.',
  CODER: 'Provide sharp technical & software engineering insight concisely.',
  TUTOR: 'Explain clearly step-by-step with a simple real-world analogy.',
  RESEARCH: 'Synthesize verified facts and real-time web context accurately.',
  COMMANDER: 'Respond with crisp executive precision focused on Android OS control.'
}

async function fetchWebSearch(query) {
  try {
    const cleanQ = query
      .replace(/^(?:who\s+is|what\s+is|where\s+is|why\s+is|why\s+do|why\s+does|how\s+come|tell\s+me\s+about|search\s+for|look\s+up|explain)\s+/i, '')
      .replace(/[?.,!]/g, '')
      .trim()

    if (!cleanQ || cleanQ.length < 2) return ''

    const snippets = []

    try {
      const wikiRes = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&utf8=&format=json&origin=*`, {
        credentials: 'omit',
        signal: AbortSignal.timeout(3500)
      })
      if (wikiRes.ok) {
        const wikiData = await wikiRes.json()
        const wikiItems = wikiData?.query?.search?.slice(0, 2) || []
        for (const item of wikiItems) {
          const cleanSnippet = item.snippet.replace(/<[^>]*>?/gm, '').trim()
          if (cleanSnippet) snippets.push(`${item.title}: ${cleanSnippet}`)
        }
      }
    } catch {}

    if (snippets.length === 0) {
      try {
        const ddgRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQ)}`, {
          credentials: 'omit',
          signal: AbortSignal.timeout(3500),
          headers: { 'Accept': 'text/html' }
        })
        if (ddgRes.ok) {
          const text = await ddgRes.text()
          const parser = new DOMParser()
          const doc = parser.parseFromString(text, 'text/html')
          const ddgSnippets = Array.from(doc.querySelectorAll('.result__snippet'))
            .slice(0, 2)
            .map(el => el.textContent.trim())
            .filter(Boolean)
          snippets.push(...ddgSnippets)
        }
      } catch {}
    }

    return snippets.length > 0 ? `[Live Web Information: ${snippets.join(' ')}]` : ''
  } catch {
    return ''
  }
}

async function runEmbeddedOsCmds(rawText, asked) {
  if (!asked.mayAct || !isStillAllowed(asked)) return ''
  const failures = []
  for (const m of String(rawText || '').matchAll(/\[\[\s*CMD\s*:\s*([^\]]+)\]\]/gi)) {
    if (!m[1].trim() || !isStillAllowed(asked)) continue
    const result = await runDeviceIntent(m[1].trim()).catch(() => null)
    if (!result?.ok) failures.push(result?.reply || 'IRIS could not do that on the phone.')
  }
  return failures.join(' ')
}

function sanitizeVoiceOutput(text) {
  if (!text) return ''
  return stripMemoryTags(text)
    .replace(/\[\[\s*CMD\s*:[^\]]*\]\]/gi, '')
    .replace(/\[\[\s*CMD[^\]]*$/gi, '')
    .replace(/\[\[\s*MEMORY[^\]]*$/gi, '')
    .replace(/[*_~`#>[\]{}()]/g, '')
    .replace(/\b(?:assistant|system|iris):\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

async function finishVoiceAnswer(raw, asked) {
  const text = sanitizeVoiceOutput(raw)
  if (!text && !/\[\[\s*CMD/i.test(raw || '')) return ''
  return sanitizeVoiceOutput(await runEmbeddedOsCmds(raw, asked)) || text
}

export function captureChat() {
  const state = useAssistantStore.getState()
  return { key: chatKeyOf(state), sessionId: state.activeSessionId, isPrivate: Boolean(state.isPrivateSession) }
}

export const isSameChat = (chat) => chatKeyOf(useAssistantStore.getState()) === chat.key

const isStillAllowed = (chat) => !chat.isPrivate || isSameChat(chat)

function saveTurn(chat, userPrompt, reply, { idPrefix, provider, rawText }) {
  if (!userPrompt || !reply || chat.isPrivate) return
  try {
    const prompt = userPrompt.split('\n[REAL-TIME DEVICE OS ACTIONS')[0].trim()
    const facts = String(rawText || '').match(/\[\[MEMORY:[^\]]+\]\]/gi) || []
    appendConversationTurn(prompt, [reply, ...facts].join(' '))
    const time = formatClock()
    const now = Date.now()
    const add = (log) => [
      ...(log || []),
      { id: `${idPrefix}_u_${now}`, time, sender: 'USER', text: prompt, type: 'user' },
      { id: `${idPrefix}_a_${now + 1}`, time, sender: 'IRIS', text: reply, type: 'assistant', provider }
    ]
    const store = useAssistantStore.getState()
    if (isSameChat(chat)) {
      store.setChatLog(add)
      store.autoTitleSession(prompt)
    } else if (store.activeSessionId === chat.sessionId) {
      useAssistantStore.setState({ _savedChatLog: add(store._savedChatLog) })
    } else {
      store.setSessions(all => all.map(s => s.id === chat.sessionId ? { ...s, log: add(s.log) } : s))
    }
    store.persistSessions()
  } catch {}
}

function syncVoiceTurnToAssistantStore(chat, userPrompt, aiReply, backendUsed, rawText = '') {
  saveTurn(chat, userPrompt, aiReply, { idPrefix: 'home', provider: backendUsed, rawText })
}

export function syncActionTurnToAssistantStore(userPrompt, actionReply, chat = captureChat()) {
  saveTurn(chat, userPrompt, actionReply, { idPrefix: 'act', provider: 'SYSTEM' })
}

async function queryNanoVoice(prompt, onChunk, history, asked) {
  const { assistantPersona = 'CHAT', webSearchEnabled = false } = useAssistantStore.getState()
  const context = webSearchEnabled || assistantPersona === 'RESEARCH' ? await fetchWebSearch(prompt) : ''
  const saved = getRollingConversationHistory()
  const recent = Array.isArray(history) && history.length >= saved.length ? history : saved
  const answer = await askNano(GenAI, {
    system: buildNanoSystem({ persona: assistantPersona, spoken: true }),
    prompt,
    history: recent.map(t => ({ role: t.role, text: t.text || t.content })),
    memories: asked.isPrivate ? [] : getLongTermMemories(),
    context,
    maxTokens: 256,
  })
  const text = sanitizeVoiceOutput(answer.text)
  if (!text) throw new Error('Gemini Nano gave an empty answer. Please try again.')
  if (onChunk) onChunk(text)
  syncVoiceTurnToAssistantStore(asked, prompt, text, 'ONDEVICE', text)
  return text
}

async function askOpenAIStyle(provider, key, messages, timeout) {
  const { res } = await requestAI({
    provider,
    key,
    send: (model) => fetch(CHAT_URLS[provider], {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(provider, key) },
      signal: AbortSignal.timeout(timeout),
      body: JSON.stringify({ model, messages, max_tokens: 2048 })
    })
  })
  const data = await res.json()
  return stripThinking(data?.choices?.[0]?.message?.content)
}

export async function queryIrisAI(prompt, onChunk, history = []) {
  const asked = { ...captureChat(), mayAct: !hasPastedText(prompt) }
  const isPrivateSession = asked.isPrivate
  let { geminiKey, groqKey, llmBackend } = useAIStore.getState()
  if (isNanoOnly(llmBackend)) return queryNanoVoice(prompt, onChunk, history, asked)
  const { assistantPersona = 'CHAT', webSearchEnabled = false } = useAssistantStore.getState()

  if (!geminiKey && !groqKey) {
    try {
      await useAIStore.getState().loadKeys()
      const refreshed = useAIStore.getState()
      geminiKey = refreshed.geminiKey
      groqKey = refreshed.groqKey
    } catch {}
  }

  if (!geminiKey) {
    geminiKey = await SecureStorage.getItem('gemini_api_key') || localStorage.getItem('gemini_api_key') || ''
  }
  if (!groqKey) {
    groqKey = await SecureStorage.getItem('groq_api_key') || localStorage.getItem('groq_api_key') || ''
  }
  const nvidiaKey = await SecureStorage.getItem('nvidia_api_key') || localStorage.getItem('nvidia_api_key') || ''

  if (!geminiKey || !groqKey) {
    try {
      const nativeCfg = await getAIConfig()
      if (!geminiKey && nativeCfg?.geminiKey) geminiKey = nativeCfg.geminiKey
      if (!groqKey && nativeCfg?.groqKey) groqKey = nativeCfg.groqKey
    } catch {}
  }

  let searchContext = ''
  if (webSearchEnabled || SEARCH_TRIGGER_PATTERNS.some(p => p.test(prompt))) {
    searchContext = await fetchWebSearch(prompt)
  }

  const personaDirective = PERSONA_VOICE_DIRECTIVES[assistantPersona] || PERSONA_VOICE_DIRECTIVES.CHAT
  const memoryBlock = isPrivateSession ? '' : buildMemoryPromptBlock()
  const persistedRolling = getRollingConversationHistory()
  const effectiveHistory = (Array.isArray(history) && history.length >= persistedRolling.length)
    ? history
    : [...persistedRolling, ...(Array.isArray(history) ? history : [])].slice(-16)

  const voiceSystemPrompt = `You are Iris, the native Android OS AI assistant integrated directly into the user's phone with real hardware, Telecom, app-launching, and Accessibility control.
PERSONA (${assistantPersona}): ${personaDirective}
${isPrivateSession ? 'PRIVACY: Incognito Zero-Trace mode is active.' : memoryBlock}
VOICE & CONTINUITY RULES:
- Deliver your answer in 1 to 2 crisp, natural, Siri-style spoken sentences.
- Maintain seamless multi-turn conversation continuity with the previous dialogue turns. Resolve pronouns ("it", "he", "she", "that", "there", "the second one") using recent conversation history and your Long-Term Memory Vault.
- LONG-TERM MEMORY EXTRACTION: Whenever the user tells you a personal fact, name, relationship, preference, schedule, or asks you to remember something, silently append [[MEMORY: <concise fact about the user>]] at the very end of your response so your Memory Vault stores it permanently.
- Never use markdown formatting (no asterisks, hashtags, or bullet symbols) since your answer is spoken aloud via TTS.
- Whenever [REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS] is included in the prompt, report each line exactly as it is written. Lines that say something was done have ALREADY been executed on the device, so confirm them naturally and never claim to be a text-only AI or in a simulated environment. Lines that say something could not be done, is locked or needs a permission did NOT happen, so say that with the reason and next step.
- SELF-HEALING OS EXECUTION: If the user asks for a device/hardware action using indirect or slang phrasing (e.g. "it's dark in here", "kill the torch", "crank the sound up") and no [REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS] tag is present, append [[CMD: <canonical command>]] at the very end of your sentence (e.g. [[CMD: turn on flashlight]], [[CMD: turn off flashlight]], [[CMD: set volume to 100%]], [[CMD: open youtube]]) and confirm it naturally.
- Current date/time: ${new Date().toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
${searchContext ? `\n${searchContext}` : ''}`

  const preferred = llmBackend || 'GEMINI'
  const hasKey = (b) => {
    if (b === 'GEMINI') return !!geminiKey
    if (b === 'GROQ') return !!groqKey
    if (b === 'NVIDIA') return !!nvidiaKey
    return true
  }

  let chain = getBackendPriorityChain(preferred).filter(hasKey)
  if (preferred && hasKey(preferred)) {
    chain = [preferred, ...chain.filter(b => b !== preferred)]
  }

  if (chain.length === 0) {
    throw new Error('Please configure your Gemini, Groq, or NVIDIA API key in Settings > IRIS Home & AI Assistant.')
  }

  // NEXT-GEN: Native LLM Function-Calling ReAct OS Agent (Plan -> Tool Call -> Observe -> Answer)
  if (shouldUseToolAgent(prompt) && asked.mayAct) {
    const executeDeviceIntentFn = async (command) => isStillAllowed(asked)
      ? runDeviceIntent(command)
      : { handled: true, ok: false, reply: 'The private chat was closed, so nothing was done.' }
    try {
      const topBackend = chain[0]
      let agentReply = null
      if (topBackend === 'GEMINI' && geminiKey) {
        await refreshModels('GEMINI', geminiKey)
        agentReply = await runGeminiToolAgent({
          apiKey: geminiKey.trim(),
          model: activeModel('GEMINI'),
          systemPrompt: voiceSystemPrompt,
          userPrompt: prompt,
          executeDeviceIntentFn,
          isPrivate: isPrivateSession,
        })
      } else if (topBackend === 'GROQ' && groqKey) {
        await refreshModels('GROQ', groqKey)
        agentReply = await runGroqToolAgent({
          apiKey: groqKey.trim(),
          model: activeModel('GROQ'),
          systemPrompt: voiceSystemPrompt,
          userPrompt: prompt,
          executeDeviceIntentFn,
          isPrivate: isPrivateSession,
        })
      }
      if (agentReply) {
        const cleanReply = stripMemoryTags(agentReply)
        if (onChunk) onChunk(cleanReply)
        if (!isPrivateSession) appendConversationTurn(prompt, cleanReply)
        return cleanReply
      }
    } catch {
      // Fall through seamlessly to standard SSE pipeline
    }
  }

  const failures = []
  const openAIKeys = { GROQ: groqKey, NVIDIA: nvidiaKey }

  for (const backend of chain) {
    try {
      if (backend === 'GEMINI' && geminiKey) {
        const contents = []
        if (Array.isArray(effectiveHistory) && effectiveHistory.length > 0) {
          for (const turn of effectiveHistory.slice(-14)) {
            if (turn.role === 'user') {
              contents.push({ role: 'user', parts: [{ text: turn.text || turn.content || '' }] })
            } else if (turn.role === 'assistant') {
              contents.push({ role: 'model', parts: [{ text: turn.text || turn.content || '' }] })
            }
          }
        }
        contents.push({ role: 'user', parts: [{ text: prompt }] })

        const { res } = await requestAI({
          provider: 'GEMINI',
          key: geminiKey,
          send: (model) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders('GEMINI', geminiKey) },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify(buildGeminiPayload(model, contents, voiceSystemPrompt))
          })
        })

        const reader = res.body.getReader()
        const decoder = new TextDecoder('utf-8')
        let fullText = ''
        let lineBuffer = ''
        let streamDone = false
        while (!streamDone) {
          const { done, value } = await reader.read()
          if (done) break
          lineBuffer += decoder.decode(value, { stream: true })
          const lines = lineBuffer.split('\n')
          lineBuffer = lines.pop() || ''
          for (const rawLine of lines) {
            const line = rawLine.trim()
            if (!line.startsWith('data:')) continue
            const dataStr = line.slice(5).trim()
            if (dataStr === '[DONE]') {
              streamDone = true
              break
            }
            try {
              const parsed = JSON.parse(dataStr)
              const text = extractGeminiPartsText(parsed?.candidates?.[0]?.content?.parts)
              if (text) {
                fullText += text
                if (onChunk) onChunk(sanitizeVoiceOutput(fullText))
              }
            } catch {}
          }
        }
        if (lineBuffer.trim().startsWith('data:')) {
          const dataStr = lineBuffer.trim().slice(5).trim()
          if (dataStr && dataStr !== '[DONE]') {
            try {
              const parsed = JSON.parse(dataStr)
              const text = extractGeminiPartsText(parsed?.candidates?.[0]?.content?.parts)
              if (text) fullText += text
            } catch {}
          }
        }
        const finalOut = await finishVoiceAnswer(fullText, asked)
        if (finalOut) {
          syncVoiceTurnToAssistantStore(asked, prompt, finalOut, 'GEMINI', fullText)
          return finalOut
        }
      }

      if (openAIKeys[backend]) {
        const messages = [{ role: 'system', content: voiceSystemPrompt }]
        if (Array.isArray(effectiveHistory) && effectiveHistory.length > 0) {
          for (const turn of effectiveHistory.slice(-14)) {
            if (turn.role === 'user' || turn.role === 'assistant') {
              messages.push({ role: turn.role, content: turn.text || turn.content || '' })
            }
          }
        }
        messages.push({ role: 'user', content: prompt })
        const raw = await askOpenAIStyle(backend, openAIKeys[backend], messages, 25000)
        const text = await finishVoiceAnswer(raw, asked)
        if (text) {
          if (onChunk) onChunk(text)
          syncVoiceTurnToAssistantStore(asked, prompt, text, backend, raw)
          return text
        }
      }

      if (backend === 'ONDEVICE') return await queryNanoVoice(prompt, onChunk, history, asked)
    } catch (e) {
      failures.push(e)
    }
  }

  if (failures.length > 0) throw pickFailure(failures)
  throw new Error('Please configure your Gemini, Groq, or NVIDIA API key in Settings > IRIS Home & AI Assistant.')
}

const DIGEST_PROMPT = 'You are IRIS Executive Digest. Produce a crisp 3-bullet summary (- ) highlighting urgent replies/questions first and FYI chatter last. Keep total output under 90 words.'

export async function queryStandaloneSummary(prompt, onChunk) {
  let { geminiKey, groqKey, llmBackend } = useAIStore.getState()
  if (isNanoOnly(llmBackend)) {
    const text = withNanoNotes(await askNano(GenAI, { system: DIGEST_PROMPT, prompt, temperature: 0.3, maxTokens: 280 }))
    if (onChunk) onChunk(text)
    return text
  }
  if (!geminiKey && !groqKey) {
    try {
      await useAIStore.getState().loadKeys()
      const refreshed = useAIStore.getState()
      geminiKey = refreshed.geminiKey
      groqKey = refreshed.groqKey
    } catch {}
  }
  if (!geminiKey) {
    geminiKey = await SecureStorage.getItem('gemini_api_key') || localStorage.getItem('gemini_api_key') || ''
  }
  if (!groqKey) {
    groqKey = await SecureStorage.getItem('groq_api_key') || localStorage.getItem('groq_api_key') || ''
  }
  const nvidiaKey = await SecureStorage.getItem('nvidia_api_key') || localStorage.getItem('nvidia_api_key') || ''
  if (!geminiKey || !groqKey) {
    try {
      const nativeCfg = await getAIConfig()
      if (!geminiKey && nativeCfg?.geminiKey) geminiKey = nativeCfg.geminiKey
      if (!groqKey && nativeCfg?.groqKey) groqKey = nativeCfg.groqKey
    } catch {}
  }

  const sysPrompt = DIGEST_PROMPT
  const preferred = llmBackend || 'GEMINI'
  const hasKey = (b) => {
    if (b === 'GEMINI') return !!geminiKey
    if (b === 'GROQ') return !!groqKey
    if (b === 'NVIDIA') return !!nvidiaKey
    return false
  }
  let chain = getBackendPriorityChain(preferred).filter(hasKey)
  if (preferred && hasKey(preferred)) {
    chain = [preferred, ...chain.filter(b => b !== preferred)]
  }

  const failures = []
  for (const backend of chain) {
    try {
      if (backend === 'GEMINI' && geminiKey) {
        const contents = [{ role: 'user', parts: [{ text: prompt }] }]
        const { res } = await requestAI({
          provider: 'GEMINI',
          key: geminiKey,
          send: (model) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders('GEMINI', geminiKey) },
            signal: AbortSignal.timeout(18000),
            body: JSON.stringify(buildGeminiPayload(model, contents, sysPrompt))
          })
        })
        const data = await res.json()
        const text = (extractGeminiPartsText(data?.candidates?.[0]?.content?.parts) || '').trim()
        if (text) {
          if (onChunk) onChunk(text)
          return text
        }
      }
      const openAIKey = { GROQ: groqKey, NVIDIA: nvidiaKey }[backend]
      if (openAIKey) {
        const messages = [{ role: 'system', content: sysPrompt }, { role: 'user', content: prompt }]
        const text = (await askOpenAIStyle(backend, openAIKey, messages, 18000)).trim()
        if (text) {
          if (onChunk) onChunk(text)
          return text
        }
      }
    } catch (e) {
      failures.push(e)
    }
  }
  throw pickFailure(failures) || new Error('Configure an AI API key in Settings to generate digests.')
}
