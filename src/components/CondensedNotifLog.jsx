import { useState, useEffect } from 'react'
import { notificationAppId, useNotificationStore } from '../stores/notificationStore'
import { useAppsStore } from '../stores/appsStore'
import { useThemeStore } from '../stores/themeStore'
import {
  isNotificationAccessGranted,
  requestNotificationAccess,
  getArchivedNotifications,
  replyToNotification,
} from './LauncherPlugin'
import HapticFeedback from '../utils/HapticFeedback'
import { openAppGuarded } from '../utils/lockedLaunch'

const INITIAL_NOTIF_RENDER_COUNT = 40

export default function CondensedNotifLog({ onClose }) {
  const { history, clearHistory, deleteHistoryItem, syncNativeArchive, dismissActive } = useNotificationStore()
  const { notifPopupsEnabled, setNotifPopupsEnabled } = useThemeStore()
  const [hasPermission, setHasPermission] = useState(true)
  const [renderLimit, setRenderLimit] = useState(INITIAL_NOTIF_RENDER_COUNT)
  const [replyingId, setReplyingId] = useState(null)
  const [replyText, setReplyText] = useState('')
  const [copiedOtpId, setCopiedOtpId] = useState(null)
  const [sentReplyId, setSentReplyId] = useState(null)

  useEffect(() => {
    if (history.length <= INITIAL_NOTIF_RENDER_COUNT) return
    const rafId = requestAnimationFrame(() => {
      setRenderLimit(history.length)
    })
    return () => cancelAnimationFrame(rafId)
  }, [history.length])

  useEffect(() => {
    let cancelled = false
    const verifyAndSync = async () => {
      const granted = await isNotificationAccessGranted()
      if (!cancelled) setHasPermission(granted)
      const archived = await getArchivedNotifications()
      if (!cancelled && Array.isArray(archived) && archived.length > 0) {
        const installed = useAppsStore.getState().installedApps || []
        syncNativeArchive(archived, installed)
      }
    }
    verifyAndSync()
    return () => {
      cancelled = true
    }
  }, [syncNativeArchive])

  const handleGrantAccess = async (e) => {
    e.stopPropagation()
    HapticFeedback.light()
    await requestNotificationAccess()
  }

  const handleLaunch = (e, item) => {
    if (e?.target?.closest?.('[data-notif-delete]')) return
    if (item.packageId) {
      HapticFeedback.light()
      openAppGuarded(notificationAppId(item), item.appName)
      onClose?.()
    }
  }

  const handleDelete = (e, id) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    HapticFeedback.selection()
    deleteHistoryItem(id)
  }

  const handleTogglePopups = (e) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    HapticFeedback.light()
    const next = !notifPopupsEnabled
    setNotifPopupsEnabled(next)
    if (!next) dismissActive()
  }

  const handleClear = (e) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    HapticFeedback.double()
    clearHistory()
  }

  return (
    <div className="flex flex-col h-full text-white/90 font-mono-data select-none">
      {/* Header bar */}
      <div className="flex items-center justify-between pb-2 border-b border-white/10 shrink-0 gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="material-symbols-outlined text-primary-fixed text-sm shrink-0">history_edu</span>
          <span className="text-[10.5px] font-bold tracking-widest uppercase text-white/80 truncate">
            ARCHIVE ({history.length})
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleTogglePopups}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); handleTogglePopups(e) }}
            className={`text-[10px] font-bold active:scale-95 px-2 py-1 rounded-md border transition-all cursor-pointer flex items-center gap-1 ${
              notifPopupsEnabled
                ? 'text-primary-fixed-dim bg-primary-fixed-dim/15 border-primary-fixed-dim/40'
                : 'text-white/50 bg-white/5 border-white/15'
            }`}
            title="Toggle Notch Notification Popups"
          >
            <span className="material-symbols-outlined text-[10px]">
              {notifPopupsEnabled ? 'notifications_active' : 'notifications_paused'}
            </span>
            <span>{notifPopupsEnabled ? 'POPUP ON' : 'SILENT'}</span>
          </button>
          {history.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); handleClear(e) }}
              className="text-[10px] font-bold text-red-300 hover:text-red-200 active:scale-95 px-2.5 py-1 rounded-md bg-red-500/20 border border-red-500/40 transition-all cursor-pointer"
            >
              CLEAR LOG
            </button>
          )}
        </div>
      </div>

      {!hasPermission && (
        <div className="mt-2 p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-amber-400 text-base shrink-0">notifications_off</span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold text-amber-300 uppercase tracking-wider">
                NOTIFICATION ACCESS REQUIRED
              </p>
              <p className="text-[10px] text-white/60 leading-tight">
                Enable listener to capture WhatsApp & deleted messages
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGrantAccess}
            className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[10px] font-bold uppercase tracking-wider shrink-0 active:scale-95 transition-transform"
          >
            ENABLE
          </button>
        </div>
      )}

      {/* List */}
      <div
        data-notif-scroll
        className="flex-1 overflow-y-auto space-y-2 pt-2 scroll-container pr-1 min-h-0"
      >
        {history.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-6 gap-2">
            <span className="material-symbols-outlined text-white/20 text-3xl">notifications_paused</span>
            <div className="text-[11px] text-white/40 tracking-wider uppercase font-semibold">NO MESSAGES RECORDED</div>
            <p className="text-[10px] text-white/25 max-w-[240px] leading-relaxed">
              Messages from WhatsApp, Instagram, Telegram & SMS are preserved here in real-time — even if deleted by the sender.
            </p>
          </div>
        ) : (
          (history.length > renderLimit ? history.slice(0, renderLimit) : history).map((item) => (
            <div
              key={item.id}
              onClick={(e) => handleLaunch(e, item)}
              className="group relative flex items-start gap-2.5 p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/5 hover:border-white/20 transition-colors cursor-pointer"
              style={{
                boxShadow: `inset 2px 0 0 ${item.color || '#00f2ff'}`,
              }}
            >
              {/* App / Category Icon */}
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: `${item.color}22`,
                  borderColor: `${item.color}55`,
                  color: item.color
                }}
              >
                <span className="material-symbols-outlined text-sm">{item.icon || 'notifications'}</span>
              </div>

              {/* Message Details */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="text-[10.5px] font-bold uppercase truncate"
                      style={{ color: item.color }}
                    >
                      {item.appName}
                    </span>
                    <span className="text-[10px] text-white/40">•</span>
                    <span className="text-[10.5px] font-semibold text-white/90 truncate max-w-[130px]">
                      {item.title}
                    </span>
                  </div>
                  <span className="text-[10px] text-white/35 shrink-0">
                    {item.time}
                  </span>
                </div>

                <p className="text-[10.5px] text-white/85 line-clamp-2 leading-relaxed break-words font-sans">
                  {item.text}
                </p>

                {(item.otpCode || item.canReply) && (
                  <div className="flex items-center flex-wrap gap-1.5 mt-1.5" onClick={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
                    {item.otpCode && (
                      <button
                        type="button"
                        onClick={() => {
                          HapticFeedback.light()
                          navigator.clipboard?.writeText?.(item.otpCode)
                          setCopiedOtpId(item.id)
                          setTimeout(() => setCopiedOtpId(null), 2000)
                        }}
                        className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/70 text-emerald-300 text-[10px] font-mono-data font-bold tracking-wider hover:bg-emerald-500/30 transition-all"
                      >
                        {copiedOtpId === item.id ? 'COPIED OTP!' : `COPY OTP: ${item.otpCode}`}
                      </button>
                    )}
                    {item.canReply && (
                      <button
                        type="button"
                        onClick={() => {
                          HapticFeedback.selection()
                          setReplyingId(replyingId === item.id ? null : item.id)
                          setReplyText('')
                        }}
                        className="px-2 py-0.5 rounded bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 text-primary-fixed-dim text-[10px] font-mono-data font-bold tracking-wider hover:bg-primary-fixed-dim/25 transition-all flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[10px]">reply</span>
                        <span>{sentReplyId === item.id ? 'SENT!' : 'REPLY'}</span>
                      </button>
                    )}
                  </div>
                )}

                {replyingId === item.id && (
                  <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      {['👍', 'On my way', 'In a meeting, will text soon'].map((quick) => (
                        <button
                          key={quick}
                          type="button"
                          onClick={async () => {
                            HapticFeedback.light()
                            const res = await replyToNotification(item.key || item.id || item.packageId, quick)
                            if (res?.success) {
                              setSentReplyId(item.id)
                              setReplyingId(null)
                              setTimeout(() => setSentReplyId(null), 2000)
                            }
                          }}
                          className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] text-white/80 font-mono-data truncate"
                        >
                          {quick}
                        </button>
                      ))}
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault()
                        if (!replyText.trim()) return
                        HapticFeedback.light()
                        const res = await replyToNotification(item.key || item.id || item.packageId, replyText.trim())
                        if (res?.success) {
                          setSentReplyId(item.id)
                          setReplyingId(null)
                          setReplyText('')
                          setTimeout(() => setSentReplyId(null), 2000)
                        }
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={`Reply to ${item.title}...`}
                        className="flex-1 bg-black/50 border border-white/15 rounded px-2 py-1 text-[10.5px] text-white outline-none focus:border-primary-fixed-dim"
                      />
                      <button
                        type="submit"
                        className="px-2 py-1 rounded bg-primary-fixed-dim text-black font-bold text-[10px] font-mono-data uppercase"
                      >
                        SEND
                      </button>
                    </form>
                  </div>
                )}

                <div className="flex items-center justify-between mt-1 pt-1 border-t border-white/5">
                  <div className="flex items-center gap-1.5">
                    {item.deletedBySender ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 tracking-wider uppercase">
                        DELETED BY SENDER
                      </span>
                    ) : item.dismissedFromSystem ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 tracking-wider uppercase">
                        CLEARED FROM BAR
                      </span>
                    ) : null}
                    <span className="text-[10px] text-primary-fixed/60 font-mono tracking-wider">
                      PRESERVED • {item.date}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-notif-delete="true"
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchEnd={(e) => e.stopPropagation()}
                    onClick={(e) => handleDelete(e, item.id)}
                    className="relative z-10 flex items-center gap-1 text-red-300/90 hover:text-red-200 active:scale-90 px-2.5 py-1.5 rounded-md bg-red-500/20 hover:bg-red-500/30 border border-red-500/35 transition-all cursor-pointer shrink-0"
                    title="Delete log entry"
                  >
                    <span className="material-symbols-outlined text-[12px]">delete</span>
                    <span className="text-[10px] font-bold tracking-wider uppercase">CLEAR</span>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
