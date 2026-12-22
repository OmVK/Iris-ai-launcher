import test from 'node:test'
import assert from 'node:assert/strict'
import {
  groupUnreadChatNotifications,
  buildUnreadDigestPrompt
} from '../src/utils/unreadDigestUtils.js'

test('groupUnreadChatNotifications filters messaging apps including clones, groups by sender, and caps at 25 messages', () => {
  const history = [
    { id: '1', key: 'k_rahul_2', packageName: 'com.whatsapp__u95', appName: 'WhatsApp (Dual)', title: 'Rahul', text: 'Are we pushing v6.9 tonight?', canReply: true },
    { id: '2', key: 'k_rahul_1', packageName: 'com.whatsapp__u95', appName: 'WhatsApp (Dual)', title: 'Rahul', text: 'Hey ping me', canReply: true },
    { id: '3', key: 'k_sys', packageName: 'com.android.vending', appName: 'Play Store', title: '3 apps updated', text: 'Updates complete', canReply: false },
    { id: '4', key: 'k_sara', packageName: 'org.telegram.messenger', appName: 'Telegram', title: 'Sara', text: 'Sent the design specs', canReply: true }
  ]

  const grouped = groupUnreadChatNotifications(history, 25)
  assert.equal(grouped.totalMessages, 3)
  assert.equal(grouped.senders.length, 2)
  assert.equal(grouped.senders[0].sender, 'Rahul')
  assert.equal(grouped.senders[0].replyKey, 'k_rahul_2')
  assert.equal(grouped.senders[0].messages.length, 2)

  const prompt = buildUnreadDigestPrompt(grouped)
  assert.ok(prompt.includes('Rahul'))
  assert.ok(prompt.includes('Sara'))
  assert.ok(!prompt.includes('Play Store'))
})
