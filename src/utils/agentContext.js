import { useAssistantStore } from '../stores/assistantStore'
import { chatKeyOf } from './chatRuns'

const emptyContext = () => ({ lastApp: null, lastContact: null, lastReplyText: '', lastAction: '', updatedAt: 0 })

const normalContext = emptyContext()
let privateContext = null
let privateKey = null

export const deviceLevels = { lastBrightness: 50, lastVolume: 50 }

export const isPrivateChat = () => Boolean(useAssistantStore.getState().isPrivateSession)

export function currentContext() {
  const state = useAssistantStore.getState()
  if (!state.isPrivateSession) {
    privateContext = null
    privateKey = null
    return normalContext
  }
  const key = chatKeyOf(state)
  if (key !== privateKey) {
    privateKey = key
    privateContext = emptyContext()
  }
  return privateContext
}

export function updateLastAgentReply(replyText) {
  const text = typeof replyText === 'string' ? replyText.trim() : ''
  if (!text) return
  const context = currentContext()
  context.lastReplyText = text
  context.updatedAt = Date.now()
}

export function getLastAgentContext() {
  return { ...currentContext(), ...deviceLevels }
}
