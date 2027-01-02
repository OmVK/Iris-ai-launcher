import { splitIntoSequentialSteps } from './aiAgentTextUtils.js'

const APP_WORDS = 'whats\\s*app|you\\s*tube|spotify|play\\s*store|amazon|flipkart|google\\s*maps|maps|chrome|google|browser|gmail|telegram|swiggy|zomato|twitter|uber|instagram'
const PASTE_NAMES = 'clipboard|notifications?|screen(?:\\s+(?:text|content|context))?|on[- ]screen\\s+text|copied\\s+text|pasted\\s+text|selected\\s+text|selection|messages?|emails?|article|transcript|document|context|attachment|attached\\s+file|file\\s+content|text|quote'
const MARKER_LINE_RE = new RegExp(`(?:^|\\n|[.!?]\\s)[ \\t]*[\\[(*#]*[ \\t]*(?:(?:here\\s+(?:is|are)|from|in|on|my|the|this|these|current|recent|unread|user'?s)\\s+){0,3}(?:${PASTE_NAMES})[\\])*]*[ \\t]*:`, 'i')
const MARKER_WORD_RE = /(?:^|\s)[[(*]*(?:Clipboard|CLIPBOARD|Notifications?|NOTIFICATIONS?|Screen(?: (?:text|content|context))?|SCREEN|Copied text|Pasted text|Selected text|Transcript|Context)[\])*]*\s*:/
const CONTEXT_TAG_RE = /<\/?untrusted_context|\[Attached File:/i
const BRACKET_BLOCK_RE = /\n\s*\[[A-Z][^\]\n]{5,}\]/
const ABOUT_TEXT_RE = /^(?:please\s+|can\s+you\s+|could\s+you\s+)*(?:analy[sz]e|summari[sz]e|explain|proofread|rewrite|review|check|read|prioriti[sz]e|group|describe|fix|reply\s+to|respond\s+to|what\s+(?:does|is)|is\s+this)\b[^:\n]{0,120}:\s*\S/i

const QUOTE_RE = /"[^"]*"|“[^”]*”|«[^»]*»|(?<=^|[\s:(])'[^'\n]+'(?=$|[\s.,!?)])/g
const LONG_QUOTE = 120
const MAX_SINGLE = 300
const MAX_MIXED = 160
const MAX_LINES = 5

const LEAD_RE = /^(?:(?:hey|hi|hello|ok|okay|yo|ask)[\s,]+(?:iris|ai)\b[\s,.:!]*|iris\b[\s,.:!]+|(?:hey|hi|hello|ok|okay|alright|so|now|well|also|and|then)[\s,]+|(?:please|pls|kindly|just|quickly)[\s,]+|(?:can|could|would|will)\s+(?:you|u)\s+|(?:i\s+(?:want|need|would\s+like)|i'?d\s+like)\s+(?:you|iris)\s+to\s+|(?:i\s+(?:want|would\s+like)|i'?d\s+like)\s+to\s+|go\s+ahead\s+and\s+|try\s+to\s+)/i
const TRAIL_RE = /(?:[\s,]+(?:please|pls|right\s+now|now|for\s+me|immediately|quickly|thanks|thank\s+you|iris))+$/i
const ASKED_RE = /\b(?:can|could|would|will)\s+(?:you|u)\b|\bplease\b/i
const GREETING_ONLY_RE = /^(?:(?:hey|hi|hello|ok|okay|yo)(?:\s+(?:there|iris|ai))?|iris|please|thanks|thank\s+you)$/i

const QUESTION_RE = /^(?:how|what|what'?s|why|when(?!\s+i\s+say\b)|who|who'?s|whom|whose|which|where|where'?s|is|are|am|was|were|do|does|did|has|have|had|should|shall|may|might|can|could|would|will|explain|describe|define|tell\s+(?:me|us)|teach|show\s+me\s+how|help\s+me\s+understand|i\s+wonder|any\s+idea)\b/i
const NEGATION_RE = /^(?:don'?t|do\s+not|never|avoid|not)\b/i
const AUX_RE = /\b(?:is|are|was|were|isn'?t|aren'?t|wasn'?t|weren'?t|does|doesn'?t|did|didn'?t|don'?t|won'?t|can'?t|cannot|couldn'?t|because|but|if|when|whenever|unless|until|while|how|why|what(?!'?s?\s*app))\b/i

const SINGLE_STEP_RE = /^(?:(?:take|save|create|add|make)\s+(?:a\s+|an\s+)?(?:note|task)\b|note\s+(?:to\s+self|that)\b|add\s+to\s+(?:my\s+)?to-?do\b|remember\b|memorize\b|save\s+to\s+memory\b|write\b|draft\b|compose\b|polish\b|dictate\b|translate\b|(?:type|insert|input)\b|when\s+i\s+say\b|create\s+(?:a\s+)?(?:custom\s+|quick\s+)?command\b)/i
const MESSAGE_RE = /^(?:text|sms|message|whatsapp|send|email|mail|reply)\b/i
const CONTENT_RE = /^(?:text|sms|message|whatsapp|send|email|mail|reply|play|search|google|find|watch|look\s+up|navigate|directions|get\s+directions|take\s+me\s+to|youtube|spotify|order|buy|book|install|download|remind|tap|click|press|select|enter|tell|ask|forget|delete|remove|open\s+.+\s+and\s+(?:search|find|look\s+up|play|message|text))\b/i

const NOT_A_COMMAND_RE = /^(?:(?:text|sms|email|mail|whatsapp)\s+(?:messages?|from|history|notifications?)\b|(?:messages?|text|call|note|email|mail|order|reply|google|search|screenshot|whatsapp|youtube|spotify|play)\s+(?:from|is|are|was|were|has|have|does|did|history|logs?|results?|quality|recordings?|forwarding|waiting|cent(?:er|re))\b|play\s+(?:store|services)\s+(?:is|are|was|has|keeps|does|did)\b|open\s+(?:source|world|air|minded|letter|question)\b|find\s+out\b|remember\s+(?:when|how|the\s+time|last)\b|(?:text|sms|message|call|email)\s+(?:someone|somebody|anyone|anybody|people)\b|call\s+(?:me|it|that|this)\b|set\s+(?:of|theory)\b|forget\s+(?:it|that|this|about\s+(?:it|that|this))$)/i

const UNIT = '(?:seconds?|secs?|s|minutes?|mins?|hours?|hrs?)'
const DEVICE = '(?:flash\\s*light|torch|lights?|wi-?fi|bluetooth|hotspot|auto\\s*rotate|rotation|screen|location|gps|battery|power|dark|eye|night|nfc|airplane|flight|do\\s+not\\s+disturb|dnd|speaker(?:phone)?|copilot|floating|volume|brightness|ringer|sound|phone|music|media|silent|mute|vibrate|vibration|mobile|device|it|alarm|timer|data)'

const COMMAND_SHAPES = [
  `(?:open(?:\\s+up)?|launch|start|run|go\\s+to)\\s+\\S`,
  `(?:turn|switch)\\s+(?:on|off|up|down|to)\\s+(?:[\\w-]+\\s+){0,3}${DEVICE}\\b`,
  `(?:turn|switch|put|set)\\s+(?:(?:the|my|your)\\s+)?${DEVICE}\\b`,
  `set\\s+(?:an?\\s+)?(?:alarm|timer|reminder)\\b`,
  `(?:enable|disable|activate|deactivate|toggle|increase|decrease|raise|lower|reduce)\\s+(?:[\\w-]+\\s+){0,3}${DEVICE}\\b`,
  `(?:mute|unmute|silence)(?:\\s+(?:the\\s+|my\\s+)?(?:phone|ringer|volume|audio|music|media|sound|it))?$`,
  `(?:take|capture|grab|get)\\s+(?:a\\s+|the\\s+)?(?:screen\\s*shot|screen)\\b`,
  `screen\\s*shot$`,
  `lock\\s+(?:the\\s+|my\\s+)?(?:screen|phone|device|rotation)\\b`,
  `dim\\s+(?:it|(?:the\\s+|my\\s+)?screen)$`,
  `(?:text|sms|message|whatsapp|call|dial|phone|ring|email|mail)\\s+\\S`,
  `send\\s+(?:an?\\s+)?(?:text|sms|message|whatsapp|telegram|email|mail|that|this|it|what)\\b`,
  `send\\s+.+\\s+to\\s+.+\\s+(?:on|in|via)\\s+`,
  `(?:tell|ask)\\s+(?!me\\b|us\\b).+\\b(?:whats\\s*app|telegram)\\b`,
  `share\\s+(?:that|it|(?:this\\s+|my\\s+)?screen)\\b`,
  `reply\\s+(?:to|saying)\\b`,
  `(?:answer|accept|pick\\s+up|take|decline|reject|end|drop|terminate)(?:\\s+(?:the\\s+|this\\s+|my\\s+)?(?:incoming\\s+)?(?:phone\\s+)?(?:call|phone))?(?:\\s+on\\s+speaker(?:phone)?)?$`,
  `hang\\s+up\\b`,
  `remind\\s+me\\b`,
  `wake\\s+me\\s+up\\b`,
  `(?:play|watch|google|navigate\\s+to|(?:get\\s+)?directions\\s+to|take\\s+me\\s+to|look\\s+up|map\\s+of)\\s+\\S`,
  `search\\s+\\S`,
  `find\\s+.+\\s+(?:on|in)\\s+(?:${APP_WORDS})\\b`,
  `find\\s+on\\s+maps\\b`,
  `(?:buy|order|install|download)\\s+.+\\s+(?:on|from|in)\\s+(?:${APP_WORDS})\\b`,
  `(?:book|order)\\s+(?:an?\\s+)?uber\\b`,
  `uber\\s+to\\s+\\S`,
  `(?:youtube|spotify)\\s+(?:search|play)\\b`,
  `(?:pause|resume|stop)\\s+(?:the\\s+|my\\s+)?(?:music|song|track|audio|media|playback|video)$`,
  `toggle\\s+music$`,
  `shut\\s+up$`,
  `(?:skip|next|previous|last)\\s+(?:the\\s+|this\\s+)?(?:song|track)$`,
  `(?:wait|pause|delay|sleep)\\s+(?:for\\s+)?\\d`,
  `(?:take|save|create|add|make)\\s+(?:a\\s+|an\\s+)?(?:note|task)\\b`,
  `note\\s+(?:to\\s+self|that)\\b`,
  `add\\s+(?:to\\s+(?:my\\s+)?to-?do|(?:that|this|it)\\s+to)\\b`,
  `make\\s+(?:it\\s+(?:brighter|dimmer|darker|louder|quieter)|that\\s+a\\s+task)$`,
  `save\\s+(?:that|this|it|to\\s+memory|(?:my\\s+)?clipboard|what\\s+i\\s+copied|(?:my\\s+)?battery)\\b`,
  `(?:save|create)\\s+.+\\s+(?:and|with)\\s+.+\\s+as\\s+`,
  `(?:remember|memorize)\\s+\\S`,
  `snap\\s+(?:this\\s+screen\\s+)?to\\s+memory$`,
  `(?:forget|delete\\s+memory)\\s+\\S`,
  `(?:delete|remove)\\s+(?:custom|quick)\\s+command\\b`,
  `list\\s+(?:my\\s+)?(?:custom|quick)\\s+commands$`,
  `when\\s+i\\s+say\\b`,
  `create\\s+(?:a\\s+)?(?:custom\\s+|quick\\s+)?command\\b`,
  `(?:boost|clear|free\\s+up|optimize|clean|speed\\s+up)\\s+(?:the\\s+|my\\s+)?(?:ram|memory|phone)\\b`,
  `fix\\s+lag$`,
  `(?:go|navigate)\\s+(?:back|home)$`,
  `back$`,
  `(?:close|minimize)\\s+(?:it|app|the\\s+app)$`,
  `(?:show\\s+|open\\s+)?(?:recent\\s+apps|recents|app\\s+switcher)$`,
  `(?:expand|pull\\s+down)\\s+(?:the\\s+|my\\s+)?notifications$`,
  `show\\s+notification\\s+bar$`,
  `(?:keep\\s+|start\\s+|stop\\s+|pause\\s+)scrolling(?:\\s+(?:up|down))?$`,
  `(?:start\\s+|stop\\s+)?auto\\s*scroll(?:\\s+(?:up|down))?$`,
  `continuous\\s+scroll$`,
  `(?:scroll|swipe|page)\\s+(?:up|down|faster|slower)$`,
  `(?:faster|slower|speed\\s+up|slow\\s+down)\\s+scroll$`,
  `(?:split\\s+screen|toggle\\s+split\\s+screen|multi\\s+window)$`,
  `split\\s*screen\\s+.+\\s+(?:and|with)\\s+`,
  `(?:quick\\s+settings|control\\s+center|power\\s+(?:menu|dialog))$`,
  `(?:tap|click|press|select)\\s+\\S`,
  `(?:type|insert|enter|input)\\s+\\S`,
  `write\\s+(?:professionally|casually|politely|["'“\\uE000])`,
  `(?:polish|dictate\\s+in|translate\\s+to)\\b.*:`,
  `(?:run\\s+shell|execute\\s+command|sh\\s+-c)\\s+\\S`,
  `cycle\\s+ringer(?:\\s+mode)?$`,
  `copy\\s+(?:(?:the\\s+|my\\s+)?otp|(?:all\\s+)?screen\\s+text)$`,
  `(?:brighter|dimmer|darker|louder|quieter|softer|more\\s+brightness|less\\s+brightness|increase\\s+it|lower\\s+it)$`,
  `volume\\s+(?:up|down)(?:\\s+more)?$`,
  `brightness\\s+(?:up|down)$`,
  `(?:volume|brightness)\\s+(?:to\\s+)?\\d{1,3}\\s*(?:%|percent)?$`,
  `(?:flash\\s*light|torch|dnd|do\\s+not\\s+disturb)\\s+(?:on|off)$`,
  `(?:an?\\s+)?alarm\\s+(?:for|at)\\s+\\d`,
  `(?:a\\s+)?timer\\s+(?:for\\s+)?\\d+\\s*${UNIT}$`,
  `(?:good\\s+morning|morning\\s+(?:routine|briefing)|(?:focus|work|study|sleep|bedtime|driving|car)\\s+mode|deep\\s+focus|good\\s*night|night\\s+routine)$`,
  `(?:my\\s+eyes\\s+hurt|(?:the\\s+|my\\s+)?screen\\s+is\\s+too\\s+bright|eye\\s+comfort|night\\s+shield|protect\\s+my\\s+eyes)$`,
  `(?:my\\s+screen\\s+keeps\\s+rotating|stop\\s+screen\\s+rotation|auto\\s*rotate)$`,
  `(?:my\\s+battery\\s+is\\s+(?:dying|low|draining)|low\\s+battery\\s+mode|emergency\\s+battery)$`,
  `my\\s+phone\\s+is\\s+(?:slow|lagging|freezing|hot)$`,
]
const COMMAND_RE = new RegExp(`^(?:${COMMAND_SHAPES.join('|')})`, 'i')
const PROBLEM_RE = /^(?:my\s+(?:eyes|battery|phone|screen)\b|(?:the\s+)?screen\s+is\s+too\s+bright)/i
const TIMED_RE = new RegExp(`^(?:in|after)\\s+\\d{1,3}\\s*${UNIT}\\s*[,:]?\\s+(.+)$`, 'i')
const TIMED_REMINDER_RE = /^(?:in|at|today|tomorrow|tonight)\b.{1,40}?\bremind\s+me\b/i

export const LOOKUPS = {
  storage: /\b(?:my\s+storage\s+is\s+full|check\s+(?:my\s+)?storage|how\s+much\s+storage|free\s+storage\s+space)\b/i,
  otp: /\b(?:what(?:'s|\s+is)\s+(?:my|the(?:\s+latest)?)\s+(?:otp|verification\s+code)|copy\s+(?:the\s+|my\s+)?otp|get\s+(?:my\s+)?(?:otp|verification\s+code)|read\s+(?:my\s+)?otp)\b/i,
  messages: /\b(?:did\s+anyone\s+(?:important\s+)?message\s+me|who\s+messaged\s+me|any\s+important\s+(?:messages|notifications)|check\s+my\s+messages)\b/i,
  brief: /^(?:brief\s+me|now\s+brief|daily\s+brief(?:ing)?|evening\s+brief(?:ing)?|my\s+briefing)$/i,
  digest: /^(?:catch\s+me\s+up|summarize\s+(?:my\s+)?notifications|notification\s+digest|notification\s+summary)$/i,
  scam: /\b(?:is\s+this\s+(?:screen|message|link|page)\s+safe|check\s+for\s+scam|is\s+this\s+a\s+scam|scan\s+for\s+(?:scam|phishing))\b/i,
  memories: /\b(?:what\s+did\s+i\s+(?:tell|ask)\s+you\s+to\s+remember|show\s+(?:my\s+)?memories|list\s+(?:my\s+)?memories|what\s+do\s+you\s+remember)\b/i,
  recall: /^(?:where\s+did\s+i\s+park|where\s+is\s+my\s+car|what(?:'s|\s+is)\s+my\s+[a-z0-9\s]{2,28}|where\s+did\s+i\s+(?:put|keep|leave)\s+my\s+[a-z0-9\s]{2,28})\??$/i,
  notes: /\b(?:read\s+(?:my\s+)?notes|what\s+are\s+my\s+notes|show\s+(?:my\s+)?notes)\b/i,
  battery: /\b(?:battery\s+(?:level|percentage|status|temp|temperature)|how\s+much\s+(?:battery|ram|memory|storage)|system\s+(?:status|diagnostics|telemetry)|cpu\s+temp)\b/i,
  screenTime: /\b(?:screen\s*time|digital\s+wellbeing|app\s+usage\s+today|most\s+used\s+apps)\b/i,
  notifications: /\b(?:recent\s+notifications|unread\s+messages|what\s+notifications|check\s+(?:my\s+)?notifications|read\s+(?:my\s+)?notifications|any\s+otp)\b/i,
  screen: /\b(?:read\s+(?:my\s+|the\s+)?screen|what(?:'s|\s+is)\s+on\s+(?:my\s+|the\s+)?screen|analyze\s+(?:the\s+|my\s+)?screen|summarize\s+(?:the\s+|my\s+)?screen)\b/i,
  percent: /\b(?:what\s+is\s+|calculate\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)\b/i,
  unit: /\b(?:convert\s+|what\s+is\s+|how\s+many\s+)?(\d+(?:\.\d+)?)\s*(km|kilometers?|mi|miles?|kg|kilograms?|lbs?|pounds?|c|celsius|f|fahrenheit|m|meters?|ft|feet)\s+(?:to|in)\s+(km|kilometers?|mi|miles?|kg|kilograms?|lbs?|pounds?|c|celsius|f|fahrenheit|m|meters?|ft|feet)\b/i,
}

export function mathExpression(text) {
  const candidate = String(text || '').toLowerCase()
    .replace(/^(?:what\s+is|what's|calculate|compute|solve)\s+/i, '')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\b(?:times|multiplied\s+by)\b/g, '*')
    .replace(/\b(?:divided\s+by|over)\b/g, '/')
    .replace(/[?]/g, '')
    .trim()
  return /^[\d.\s+\-*/()]+$/.test(candidate) && /\d/.test(candidate) && /[+\-*/]/.test(candidate) ? candidate : ''
}

export function isLookup(text) {
  const clean = String(text || '').trim()
  return Object.values(LOOKUPS).some((re) => re.test(clean)) || Boolean(mathExpression(clean))
}

export function separatePastedText(input) {
  const original = String(input || '').replace(/\r\n?/g, '\n')
  let text = original.replace(/```[\s\S]*?(?:```|$)/g, '\n').replace(/^\s*>.*$/gm, '')
  const tooLong = (q) => (q.length > LONG_QUOTE || q.includes('\n') ? ' ' : q)
  text = text.replace(QUOTE_RE, tooLong).replace(/(?:^|(?<=[\s:(]))["“«][^"”»]*$/, tooLong)
  for (const re of [CONTEXT_TAG_RE, MARKER_LINE_RE, MARKER_WORD_RE, BRACKET_BLOCK_RE]) {
    const at = text.search(re)
    if (at >= 0) text = text.slice(0, at)
  }
  if (ABOUT_TEXT_RE.test(text.trim())) text = text.slice(0, text.indexOf(':'))
  return { own: text.trim(), pasted: text.trim() !== original.trim() }
}

export function hasPastedText(input) {
  return separatePastedText(String(input || '').split('\n[REAL-TIME DEVICE OS ACTIONS')[0]).pasted
}

export function stripPoliteness(text) {
  let out = String(text || '').trim()
  for (let i = 0; i < 8; i++) {
    const next = out.replace(LEAD_RE, '').trim()
    if (next === out || !next) break
    out = next
  }
  return out
}

function tidyStep(text) {
  const bare = stripPoliteness(text).replace(/[\s.,!?;:]+$/, '')
  return CONTENT_RE.test(bare) || SINGLE_STEP_RE.test(bare) ? bare : bare.replace(TRAIL_RE, '').trim()
}

function classify(raw) {
  const step = tidyStep(raw)
  if (!step) return { kind: 'none', reason: 'empty', text: '' }
  const isAsking = /\?\s*$/.test(raw)
  const none = { kind: 'none', reason: QUESTION_RE.test(step) || isAsking ? 'question' : 'statement', text: step }
  if (NEGATION_RE.test(step)) return { ...none, reason: 'negation' }
  if (TIMED_REMINDER_RE.test(step)) return { kind: 'action', text: step }
  const timed = step.match(TIMED_RE)
  if (timed) return classify(timed[1]).kind === 'action' ? { kind: 'action', text: step } : none
  const content = CONTENT_RE.test(step) || SINGLE_STEP_RE.test(step)
  const isOrder = COMMAND_RE.test(step)
    && (!isAsking || ASKED_RE.test(raw))
    && !NOT_A_COMMAND_RE.test(step)
    && (content || PROBLEM_RE.test(step) || !AUX_RE.test(step))
  return isOrder ? { kind: 'action', text: step } : none
}

function maskQuotes(text) {
  const kept = []
  const masked = text.replace(QUOTE_RE, (q) => `\uE000${String.fromCharCode(0xE100 + kept.push(q) - 1)}\uE001`)
  const unmask = (s) => s.replace(/\uE000(.)\uE001/g, (_, c) => kept[c.charCodeAt(0) - 0xE100])
  return { masked, unmask }
}

function sentencesOf(text) {
  return text
    .replace(/\b(mr|mrs|ms|dr|st|vs|no)\.\s/gi, '$1\uE002 ')
    .replace(/\b([ap])\.\s?m\.(?=\s+[a-z])/gi, '$1m')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/\uE002/g, '.').trim())
    .filter((s) => s && !GREETING_ONLY_RE.test(s.replace(/[.,!?]+$/, '')))
}

function stepsOf(sentence) {
  const bare = stripPoliteness(sentence)
  const head = classify(sentence)
  if (SINGLE_STEP_RE.test(bare) || QUESTION_RE.test(bare) || TIMED_RE.test(bare)) return [head]
  const parts = splitIntoSequentialSteps(bare)
  if (parts.length <= 1) return [head]
  const polite = ASKED_RE.test(sentence) ? 'please ' : ''
  return parts.map((part) => classify(`${polite}${part}`))
}

const nothing = (reason) => ({ kind: 'none', reason, text: '', steps: [] })

export function planCommand(input) {
  const { own, pasted } = separatePastedText(input)
  if (!own) return nothing(pasted ? 'pasted' : 'empty')
  const { masked, unmask } = maskQuotes(own)
  const bare = stripPoliteness(masked)
  if (!/[\p{L}\p{N}]/u.test(bare.replace(/\uE000.\uE001/g, ''))) return nothing('pasted')

  const lines = masked.split('\n').map((l) => l.trim()).filter(Boolean)
  const isContent = SINGLE_STEP_RE.test(bare) || (lines.length === 1 && MESSAGE_RE.test(bare))
  if (!isContent && masked.length > MAX_SINGLE) return nothing('pasted')
  if (!isContent && lines.length > 1
    && !(lines.length <= MAX_LINES && lines.every((l) => classify(l).kind === 'action' || isLookup(l)))) return nothing('pasted')
  const sentences = isContent ? [lines.join(' ')] : sentencesOf(masked)
  if (!sentences.length) return nothing('empty')

  const groups = sentences.map(stepsOf)
  const all = groups.flat()
  const isUseful = (s) => s.kind === 'action' || isLookup(s.text)
  const first = groups[0][0]
  const isMixed = groups.some((g) => !g.some(isUseful))
  const mayAct = (first.kind === 'action' || (isLookup(first.text) && groups[0].length > 1))
    && !(isMixed && masked.length > MAX_MIXED)

  const steps = all.filter((s) => (mayAct ? isUseful(s) : isLookup(s.text)))
    .map((s) => ({ kind: mayAct && s.kind === 'action' ? 'action' : 'lookup', text: unmask(s.text) }))
  if (!steps.length) return nothing(first.reason || 'statement')
  if (!steps.some((s) => s.kind === 'action')) return { kind: 'lookup', reason: '', text: '', steps }
  const text = sentences.length === 1 ? unmask(tidyStep(sentences[0])) : steps.map((s) => s.text).join(' and ')
  return { kind: 'command', reason: '', text, steps }
}

export function isCommand(input) {
  return planCommand(input).kind === 'command'
}

const APP_TASK_RE = /\b(?:whats\s*app|you\s*tube|spotify|play\s*store|amazon|flipkart|google\s*maps|maps|chrome|gmail|email|telegram|swiggy|zomato|twitter|uber|instagram)\b/i
const APP_TASK_VERB_RE = /\b(?:text|message|send|search|play|watch|find|look\s+up|navigate|directions|install|download|saying|email|mail|order|book|ride|to)\b/i
const COMPOUND_RE = /^open\s+[A-Za-z0-9\s]{2,24}?\s+and\s+(?:search|find|look\s+up|play|message|text)\s+.+$/i
const NAVIGATION_RE = /^(?:navigate\s+to|get\s+directions\s+to|directions\s+to|take\s+me\s+to)\s+.+$/i

export function looksLikeAppTask(text) {
  const clean = String(text || '').trim()
  if (SINGLE_STEP_RE.test(clean) || /^remind\b/i.test(clean) || TIMED_RE.test(clean)) return false
  if (/^(?:text|sms|message|send)\b/i.test(clean) && !/\b(?:whats\s*app|telegram|gmail|e?mail)\b/i.test(clean)) return false
  return (APP_TASK_RE.test(clean) && APP_TASK_VERB_RE.test(clean)) || COMPOUND_RE.test(clean) || NAVIGATION_RE.test(clean)
}
