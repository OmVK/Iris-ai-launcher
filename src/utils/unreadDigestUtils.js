const CHAT_PACKAGE_KEYWORDS = [
  'whatsapp',
  'telegram',
  'instagram',
  'messaging',
  '.mms',
  'orca',
  'messenger',
  'slack',
  'discord',
  'signal',
  'viber',
  'line',
  'wechat'
]

export function isMessagingNotification(item) {
  if (!item || typeof item !== 'object') return false
  const text = String(item.text || '').trim()
  if (!text) return false
  if (item.canReply) return true
  const pkg = String(item.packageName || item.packageId || '').toLowerCase()
  return CHAT_PACKAGE_KEYWORDS.some(k => pkg.includes(k))
}

export function groupUnreadChatNotifications(history = [], maxMessages = 25) {
  if (!Array.isArray(history) || history.length === 0) {
    return { totalMessages: 0, senders: [] }
  }

  const senderMap = new Map()
  let totalMessages = 0

  for (const item of history) {
    if (totalMessages >= maxMessages) break
    if (!isMessagingNotification(item)) continue

    const pkg = String(item.packageName || item.packageId || 'chat')
    const appName = String(item.appName || 'Chat')
    const sender = String(item.title || appName).trim()
    const text = String(item.text || '').trim()
    if (!text) continue

    const groupKey = `${pkg}::${sender}`
    let entry = senderMap.get(groupKey)
    if (!entry) {
      const replyKey = String(item.key || item.id || '')
      entry = {
        senderKey: groupKey,
        sender,
        appName,
        packageName: pkg,
        replyKey,
        canReply: Boolean(item.canReply && replyKey),
        messages: []
      }
      senderMap.set(groupKey, entry)
    }
    if (entry.messages.length < 6) {
      entry.messages.push(text)
    }
    totalMessages++
  }

  return {
    totalMessages,
    senders: Array.from(senderMap.values())
  }
}

export function buildUnreadDigestPrompt(grouped) {
  if (!grouped || !Array.isArray(grouped.senders) || grouped.senders.length === 0) {
    return ''
  }
  const lines = grouped.senders.map(s => {
    const msgs = s.messages.join(' | ')
    return `[${s.appName}] ${s.sender}: ${msgs}`
  })
  return `Summarize these ${grouped.totalMessages} unread chat notifications into exactly 3 concise bullet points (- ). Prioritize who needs an urgent reply or deadline first, then summarize lower-priority/FYI messages:\n\n${lines.join('\n')}`
}
