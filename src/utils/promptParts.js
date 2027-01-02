const CONTEXT_LIMIT = 4000
const FILE_LIMIT = 12000

const DEFAULT_QUESTIONS = {
  CLIPBOARD: 'Analyze or summarize this text.',
  NOTIFS: 'Summarize and prioritize these notifications.',
}

const safeBody = (text) => String(text).slice(0, CONTEXT_LIMIT).replace(/<(\/?)untrusted_context/gi, '‹$1untrusted_context')

export const contextBlocks = (contexts) => (contexts || [])
  .filter(c => c?.text?.trim())
  .map(c => `\n\n${c.label}:\n<untrusted_context type="${c.kind.toLowerCase()}">\n${safeBody(c.text)}\n</untrusted_context>`)
  .join('')

export const messageText = (msg) => `${msg.text}${contextBlocks(msg.contexts)}`

export const addContext = (contexts, next) => [...(contexts || []).filter(c => c.kind !== next.kind), next]

export function buildPromptParts(rawPrompt, { image, file, contexts, command } = {}) {
  const typed = (rawPrompt || '').trim()
  const attached = (contexts || []).filter(c => c?.text?.trim())
  let shown = typed
  if (!shown && image) shown = 'Analyze this image in detail and explain or solve what you see.'
  else if (!shown && file) shown = `Analyze and summarize the attached file (${file.name}).`
  else if (!shown && attached.length > 0) shown = attached.map(c => DEFAULT_QUESTIONS[c.kind] || DEFAULT_QUESTIONS.CLIPBOARD).join(' ')
  const fileBlock = shown && file?.content
    ? `\n\n[Attached File: ${file.name}]\n\`\`\`\n${String(file.content).slice(0, FILE_LIMIT)}\n\`\`\``
    : ''
  return {
    shown,
    command: command === undefined ? typed : command,
    contexts: attached,
    full: shown && `${shown}${contextBlocks(attached)}${fileBlock}`,
  }
}
