import { formatClock } from './clockFormat'
import { useAIStore } from '../stores/aiStore'
import { useAssistantStore } from '../stores/assistantStore'
import { SecureStorage } from './secureStorage'
import { GenAI } from '../components/GenAIPlugin'
import { getBackendPriorityChain, getSanitizedOllamaEndpoint } from './AIProviderManager'
import {
  resolveWorkingGroqModel,
  sanitizeGeminiModelId,
  buildGeminiPayload,
  extractGeminiPartsText,
  getGeminiFallbackChain,
  isModelDiscontinuedError,
  markGeminiModelDiscontinued,
} from './modelResolver'
import { explainBackendError, isLocalOnly, isNanoOnly } from './backendChain'
import { askNano, withNanoNotes } from './nanoClient'
import { buildNanoSystem } from './nanoPrompt'
import { getAIConfig } from '../components/LauncherPlugin'
import { executeDeviceAgentIntent } from './aiAgentTools'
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

function runEmbeddedOsCmds(rawText) {
  if (!rawText || typeof rawText !== 'string') return
  const matches = [...rawText.matchAll(/\[\[\s*CMD\s*:\s*([^\]]+)\]\]/gi)]
  for (const m of matches) {
    if (m[1]?.trim()) {
      executeDeviceAgentIntent(m[1].trim()).catch(() => {})
    }
  }
}

function sanitizeVoiceOutput(text, executeCmds = false) {
  if (!text) return ''
  if (executeCmds) runEmbeddedOsCmds(text)
  return stripMemoryTags(text)
    .replace(/\[\[\s*CMD\s*:[^\]]*\]\]/gi, '')
    .replace(/\[\[\s*CMD[^\]]*$/gi, '')
    .replace(/\[\[\s*MEMORY[^\]]*$/gi, '')
    .replace(/[*_~`#>[\]{}()]/g, '')
    .replace(/\b(?:assistant|system|iris):\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function syncVoiceTurnToAssistantStore(userPrompt, aiReply, backendUsed, rawText = '') {
  try {
    const store = useAssistantStore.getState()
    if (!userPrompt || !aiReply) return
    const CleanPrompt = userPrompt.split('\n[REAL-TIME DEVICE OS ACTIONS')[0].trim()
    if (!store.isPrivateSession) {
      appendConversationTurn(CleanPrompt, rawText || aiReply)
      const nowTime = formatClock()
      store.setChatLog(prev => [
        ...prev,
        { id: `home_u_${Date.now()}`, time: nowTime, sender: 'USER', text: CleanPrompt, type: 'user' },
        { id: `home_a_${Date.now() + 1}`, time: nowTime, sender: 'IRIS', text: aiReply, type: 'assistant', provider: backendUsed }
      ])
      store.autoTitleSession(CleanPrompt)
      store.persistSessions()
    }
  } catch {}
}

export function syncActionTurnToAssistantStore(userPrompt, actionReply) {
  try {
    const store = useAssistantStore.getState()
    if (!userPrompt || !actionReply) return
    const CleanPrompt = userPrompt.split('\n[REAL-TIME DEVICE OS ACTIONS')[0].trim()
    if (!store.isPrivateSession) {
      appendConversationTurn(CleanPrompt, actionReply)
      const nowTime = formatClock()
      store.setChatLog(prev => [
        ...prev,
        { id: `act_u_${Date.now()}`, time: nowTime, sender: 'USER', text: CleanPrompt, type: 'user' },
        { id: `act_a_${Date.now() + 1}`, time: nowTime, sender: 'IRIS', text: actionReply, type: 'assistant', provider: 'SYSTEM' }
      ])
      store.autoTitleSession(CleanPrompt)
      store.persistSessions()
    }
  } catch {}
}

async function queryNanoVoice(prompt, onChunk, history) {
  const { assistantPersona = 'CHAT', webSearchEnabled = false, isPrivateSession = false } = useAssistantStore.getState()
  const context = webSearchEnabled || assistantPersona === 'RESEARCH' ? await fetchWebSearch(prompt) : ''
  const saved = getRollingConversationHistory()
  const recent = Array.isArray(history) && history.length >= saved.length ? history : saved
  const answer = await askNano(GenAI, {
    system: buildNanoSystem({ persona: assistantPersona, spoken: true }),
    prompt,
    history: recent.map(t => ({ role: t.role, text: t.text || t.content })),
    memories: isPrivateSession ? [] : getLongTermMemories(),
    context,
    maxTokens: 256,
  })
  const text = sanitizeVoiceOutput(answer.text)
  if (!text) throw new Error('Gemini Nano gave an empty answer. Please try again.')
  if (onChunk) onChunk(text)
  syncVoiceTurnToAssistantStore(prompt, text, 'ONDEVICE', text)
  return text
}

export async function queryIrisAI(prompt, onChunk, history = []) {
  let { geminiKey, groqKey, llmBackend } = useAIStore.getState()
  if (isNanoOnly(llmBackend)) return queryNanoVoice(prompt, onChunk, history)
  const { assistantPersona = 'CHAT', webSearchEnabled = false, isPrivateSession = false } = useAssistantStore.getState()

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
  if (webSearchEnabled || (!isLocalOnly(llmBackend) && SEARCH_TRIGGER_PATTERNS.some(p => p.test(prompt)))) {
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
- Whenever [REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS] is included in the prompt, those actions have ALREADY been physically executed on the device. Confirm them naturally and never claim to be a text-only AI or in a simulated environment.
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
  if (shouldUseToolAgent(prompt)) {
    try {
      const topBackend = chain[0]
      let agentReply = null
      if (topBackend === 'GEMINI' && geminiKey) {
        const gModel = sanitizeGeminiModelId(useAIStore.getState().geminiModel || localStorage.getItem('gemini_model') || 'gemini-2.5-flash')
        agentReply = await runGeminiToolAgent({
          apiKey: geminiKey.trim(),
          model: gModel,
          systemPrompt: voiceSystemPrompt,
          userPrompt: prompt,
          executeDeviceIntentFn: executeDeviceAgentIntent,
        })
      } else if (topBackend === 'GROQ' && groqKey) {
        const qModel = await resolveWorkingGroqModel(groqKey.trim())
        agentReply = await runGroqToolAgent({
          apiKey: groqKey.trim(),
          model: qModel,
          systemPrompt: voiceSystemPrompt,
          userPrompt: prompt,
          executeDeviceIntentFn: executeDeviceAgentIntent,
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

  let lastError = null

  for (const backend of chain) {
    try {
      if (backend === 'GEMINI' && geminiKey) {
        const cleanKey = geminiKey.trim()
        let model = sanitizeGeminiModelId(useAIStore.getState().geminiModel || localStorage.getItem('gemini_model') || 'gemini-2.5-flash')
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

        const doGeminiFetch = (mId) =>
          fetch(`https://generativelanguage.googleapis.com/v1beta/models/${mId}:streamGenerateContent?alt=sse`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify(buildGeminiPayload(mId, contents, voiceSystemPrompt))
          })

        let res = await doGeminiFetch(model)
        let primaryErrMsg = ''
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          primaryErrMsg = errData?.error?.message || `Gemini failed (HTTP ${res.status})`
          if (isModelDiscontinuedError(res.status, primaryErrMsg)) {
            markGeminiModelDiscontinued(model)
          }
          if ([400, 403, 404, 429, 503].includes(res.status)) {
            const candidates = await getGeminiFallbackChain(cleanKey, model)
            for (const candidate of candidates) {
              if (candidate === model) continue
              const retryRes = await doGeminiFetch(candidate)
              if (retryRes.ok) {
                model = candidate
                res = retryRes
                try { useAIStore.getState().setGeminiModel(candidate) } catch {}
                break
              } else {
                const retryErr = await retryRes.json().catch(() => ({}))
                if (isModelDiscontinuedError(retryRes.status, retryErr?.error?.message)) {
                  markGeminiModelDiscontinued(candidate)
                }
              }
            }
          }
        }
        if (!res.ok) {
          lastError = new Error(primaryErrMsg || `Gemini failed (HTTP ${res.status})`)
          console.warn('[IRIS] Gemini failed:', lastError.message)
          continue
        }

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
        const finalOut = sanitizeVoiceOutput(fullText, true)
        if (finalOut) {
          syncVoiceTurnToAssistantStore(prompt, finalOut, 'GEMINI', fullText)
          return finalOut
        }
      }

      if (backend === 'GROQ' && groqKey) {
        const messages = [{ role: 'system', content: voiceSystemPrompt }]
        if (Array.isArray(effectiveHistory) && effectiveHistory.length > 0) {
          for (const turn of effectiveHistory.slice(-14)) {
            if (turn.role === 'user' || turn.role === 'assistant') {
              messages.push({ role: turn.role, content: turn.text || turn.content || '' })
            }
          }
        }
        messages.push({ role: 'user', content: prompt })

        let groqModel = (useAIStore.getState().groqModel || localStorage.getItem('groq_model') || 'llama-3.3-70b-versatile').trim().replace(/\s+/g, '-')
        const doGroqFetch = (mId) =>
          fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${groqKey}`,
              'Content-Type': 'application/json'
            },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({ model: mId, messages })
          })

        let res = await doGroqFetch(groqModel)
        if (!res.ok && (res.status === 400 || res.status === 404)) {
          const fallback = await resolveWorkingGroqModel(groqKey, groqModel)
          if (fallback && fallback !== groqModel) {
            groqModel = fallback
            res = await doGroqFetch(groqModel)
          }
        }
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          lastError = new Error(errData?.error?.message || `Groq failed (HTTP ${res.status})`)
          console.warn('[IRIS] Groq failed:', lastError.message)
          continue
        }
        const data = await res.json()
        const rawGroq = data?.choices?.[0]?.message?.content || ''
        const text = sanitizeVoiceOutput(rawGroq, true)
        if (text) {
          if (onChunk) onChunk(text)
          syncVoiceTurnToAssistantStore(prompt, text, 'GROQ', rawGroq)
          return text
        }
      }

      if (backend === 'NVIDIA' && nvidiaKey) {
        const messages = [{ role: 'system', content: voiceSystemPrompt }]
        if (Array.isArray(effectiveHistory) && effectiveHistory.length > 0) {
          for (const turn of effectiveHistory.slice(-14)) {
            if (turn.role === 'user' || turn.role === 'assistant') {
              messages.push({ role: turn.role, content: turn.text || turn.content || '' })
            }
          }
        }
        messages.push({ role: 'user', content: prompt })
        const nvidiaModel = (localStorage.getItem('nvidia_model') || 'meta/llama-3.1-70b-instruct').trim()
        const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${nvidiaKey}`,
            'Content-Type': 'application/json'
          },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            model: nvidiaModel,
            messages,
            max_tokens: 320
          })
        })
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          lastError = new Error(errData?.error?.message || `NVIDIA failed (HTTP ${res.status})`)
          console.warn('[IRIS] NVIDIA failed:', lastError.message)
          continue
        }
        const data = await res.json()
        const rawNvidia = data?.choices?.[0]?.message?.content || ''
        const text = sanitizeVoiceOutput(rawNvidia, true)
        if (text) {
          if (onChunk) onChunk(text)
          syncVoiceTurnToAssistantStore(prompt, text, 'NVIDIA', rawNvidia)
          return text
        }
      }

      if (backend === 'OLLAMA') {
        const endpoint = getSanitizedOllamaEndpoint()
        const ollamaModel = localStorage.getItem('ollama_model') || localStorage.getItem('ollama_active_model') || 'llama3'
        const messages = [{ role: 'system', content: voiceSystemPrompt }]
        if (Array.isArray(effectiveHistory) && effectiveHistory.length > 0) {
          for (const turn of effectiveHistory.slice(-10)) {
            if (turn.role === 'user' || turn.role === 'assistant') {
              messages.push({ role: turn.role, content: turn.text || turn.content || '' })
            }
          }
        }
        messages.push({ role: 'user', content: prompt })
        const res = await fetch(`${endpoint}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            model: ollamaModel,
            messages,
            stream: false
          })
        })
        if (!res.ok) {
          lastError = new Error(`Ollama failed (HTTP ${res.status})`)
          continue
        }
        const data = await res.json()
        const rawOllama = data?.message?.content || data?.response || ''
        const text = sanitizeVoiceOutput(rawOllama, true)
        if (text) {
          if (onChunk) onChunk(text)
          syncVoiceTurnToAssistantStore(prompt, text, 'OLLAMA', rawOllama)
          return text
        }
      }

      if (backend === 'ONDEVICE') return await queryNanoVoice(prompt, onChunk, history)
    } catch (e) {
      lastError = explainBackendError(backend, e)
    }
  }

  if (lastError) throw lastError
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
    return b === 'OLLAMA'
  }
  let chain = getBackendPriorityChain(preferred).filter(hasKey)
  if (preferred && hasKey(preferred)) {
    chain = [preferred, ...chain.filter(b => b !== preferred)]
  }

  let lastErr = null
  for (const backend of chain) {
    try {
      if (backend === 'GEMINI' && geminiKey) {
        const cleanKey = geminiKey.trim()
        const model = sanitizeGeminiModelId(useAIStore.getState().geminiModel || localStorage.getItem('gemini_model') || 'gemini-2.5-flash')
        const contents = [{ role: 'user', parts: [{ text: prompt }] }]
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey },
          signal: AbortSignal.timeout(18000),
          body: JSON.stringify(buildGeminiPayload(model, contents, sysPrompt))
        })
        if (!res.ok) {
          lastErr = new Error(`Gemini HTTP ${res.status}`)
          continue
        }
        const data = await res.json()
        const text = (extractGeminiPartsText(data?.candidates?.[0]?.content?.parts) || '').trim()
        if (text) {
          if (onChunk) onChunk(text)
          return text
        }
      }
      if (backend === 'GROQ' && groqKey) {
        const groqModel = await resolveWorkingGroqModel(groqKey.trim())
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${groqKey.trim()}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(18000),
          body: JSON.stringify({
            model: groqModel,
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: prompt }],
            max_tokens: 280
          })
        })
        if (!res.ok) {
          lastErr = new Error(`Groq HTTP ${res.status}`)
          continue
        }
        const data = await res.json()
        const text = (data?.choices?.[0]?.message?.content || '').trim()
        if (text) {
          if (onChunk) onChunk(text)
          return text
        }
      }
      if (backend === 'NVIDIA' && nvidiaKey) {
        const nvidiaModel = (localStorage.getItem('nvidia_model') || 'meta/llama-3.1-70b-instruct').trim()
        const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${nvidiaKey.trim()}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(18000),
          body: JSON.stringify({
            model: nvidiaModel,
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: prompt }],
            max_tokens: 280
          })
        })
        if (!res.ok) continue
        const data = await res.json()
        const text = (data?.choices?.[0]?.message?.content || '').trim()
        if (text) {
          if (onChunk) onChunk(text)
          return text
        }
      }
      if (backend === 'OLLAMA') {
        const endpoint = getSanitizedOllamaEndpoint()
        const ollamaModel = localStorage.getItem('ollama_model') || 'llama3'
        const res = await fetch(`${endpoint}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            model: ollamaModel,
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: prompt }],
            stream: false
          })
        })
        if (!res.ok) continue
        const data = await res.json()
        const text = (data?.message?.content || data?.response || '').trim()
        if (text) {
          if (onChunk) onChunk(text)
          return text
        }
      }
    } catch (e) {
      lastErr = explainBackendError(backend, e)
    }
  }
  throw lastErr || new Error('Configure an AI API key in Settings to generate digests.')
}
