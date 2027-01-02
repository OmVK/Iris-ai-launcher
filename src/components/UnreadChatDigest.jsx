import React, { useState, useMemo, useCallback } from 'react'
import { groupUnreadChatNotifications, buildUnreadDigestPrompt } from '../utils/unreadDigestUtils'
import { queryStandaloneSummary } from '../utils/aiQueryBridge'
import { replyToNotification } from './LauncherPlugin'
import { notificationAppId } from '../stores/notificationStore'
import { openAppGuarded } from '../utils/lockedLaunch'
import HapticFeedback from '../utils/HapticFeedback'

export default function UnreadChatDigest({ history = [] }) {
  const [digest, setDigest] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [activeSenderKey, setActiveSenderKey] = useState('')
  const [replyDraft, setReplyDraft] = useState('')
  const [replyStatus, setReplyStatus] = useState('')

  const grouped = useMemo(() => groupUnreadChatNotifications(history.map(n => ({ ...n, packageName: notificationAppId(n) })), 25), [history])

  const handleGenerateDigest = useCallback(async () => {
    if (loading || grouped.totalMessages < 2) return
    HapticFeedback.light()
    setLoading(true)
    setError('')
    try {
      const prompt = buildUnreadDigestPrompt(grouped)
      const summary = await queryStandaloneSummary(prompt, (chunk) => setDigest(chunk))
      setDigest(summary)
    } catch (e) {
      setError(e?.message || 'Unable to summarize unread chats')
    } finally {
      setLoading(false)
    }
  }, [grouped, loading])

  const handleSendQuickReply = useCallback(async (senderEntry) => {
    const text = replyDraft.trim()
    if (!text || !senderEntry) return
    HapticFeedback.light()
    if (senderEntry.canReply && senderEntry.replyKey) {
      const res = await replyToNotification(senderEntry.replyKey, text)
      if (res?.success || res?.sent) {
        setReplyStatus(`Replied to ${senderEntry.sender}`)
        setReplyDraft('')
        setActiveSenderKey('')
        setTimeout(() => setReplyStatus(''), 2500)
        return
      }
    }
    try {
      await navigator.clipboard?.writeText(text)
    } catch {}
    setReplyStatus(`Copied reply — opening ${senderEntry.appName}`)
    setReplyDraft('')
    setActiveSenderKey('')
    openAppGuarded(senderEntry.packageName, senderEntry.appName)
    setTimeout(() => setReplyStatus(''), 2500)
  }, [replyDraft])

  if (grouped.totalMessages < 2) return null

  const activeSender = grouped.senders.find(s => s.senderKey === activeSenderKey) || null

  return (
    <div className="pt-2 border-t border-white/10 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-mono-data uppercase tracking-wider text-[#00f2ff]/80">
          {grouped.totalMessages} Unread Chat Messages ({grouped.senders.length} senders)
        </span>
        <button
          type="button"
          onClick={handleGenerateDigest}
          disabled={loading}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-mono-data font-bold bg-[#00f2ff]/15 border border-[#00f2ff]/40 text-[#00f2ff] hover:bg-[#00f2ff]/25 transition-all disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-xs">auto_awesome</span>
          <span>{loading ? 'Summarizing...' : (digest ? 'Refresh Digest' : 'AI Catch-Up Digest')}</span>
        </button>
      </div>

      {error && (
        <p className="text-[11px] font-mono-data text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-2.5 py-1.5">
          {error}
        </p>
      )}

      {digest && (
        <div className="p-3 rounded-xl bg-[#00f2ff]/[0.06] border border-[#00f2ff]/25 space-y-2">
          <p className="text-[11px] text-white/90 font-sans whitespace-pre-line leading-relaxed">
            {digest}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap pt-1">
            {grouped.senders.slice(0, 5).map(s => (
              <button
                key={s.senderKey}
                type="button"
                onClick={() => {
                  HapticFeedback.selection()
                  setActiveSenderKey(prev => (prev === s.senderKey ? '' : s.senderKey))
                  setReplyDraft('')
                }}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-mono-data border transition-all ${
                  activeSenderKey === s.senderKey
                    ? 'bg-[#00f2ff]/25 border-[#00f2ff] text-[#00f2ff]'
                    : 'bg-white/5 border-white/10 text-white/75 hover:text-white'
                }`}
              >
                Reply: {s.sender}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeSender && (
        <div className="flex items-center gap-1.5 pt-0.5">
          <input
            type="text"
            value={replyDraft}
            onChange={e => setReplyDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleSendQuickReply(activeSender) }}
            placeholder={`Quick reply to ${activeSender.sender}...`}
            className="flex-1 bg-black/50 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white font-mono-data focus:border-[#00f2ff]/50 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleSendQuickReply(activeSender)}
            disabled={!replyDraft.trim()}
            className="px-3 py-1.5 rounded-xl bg-[#00f2ff] text-black text-[11px] font-mono-data font-bold disabled:opacity-40"
          >
            SEND
          </button>
        </div>
      )}

      {replyStatus && (
        <p className="text-[10.5px] font-mono-data text-emerald-400">{replyStatus}</p>
      )}
    </div>
  )
}
