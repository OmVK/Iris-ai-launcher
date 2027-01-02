import { formatClock } from '../utils/clockFormat.js'
import { create } from 'zustand'
import { getAppTheme } from '../utils/notificationColor'
import { useAppStore } from './appStore'
import { useAppsStore } from './appsStore'
import { clearArchivedNotifications, deleteArchivedNotification } from '../components/LauncherPlugin'

const STORAGE_KEY = 'iris_notification_history'
const CLEARED_AT_KEY = 'iris_notif_cleared_at'
const DELETED_SIGS_KEY = 'iris_notif_deleted_sigs'
const MAX_HISTORY = 100

function loadSavedHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch { }
  return []
}

function getClearedAt() {
  try {
    return parseInt(localStorage.getItem(CLEARED_AT_KEY) || '0', 10) || 0
  } catch {
    return 0
  }
}

function getDeletedSigs() {
  try {
    const raw = localStorage.getItem(DELETED_SIGS_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr : [])
  } catch {
    return new Set()
  }
}

function addDeletedSig(sig) {
  if (!sig) return
  try {
    const set = getDeletedSigs()
    if (Array.isArray(sig)) {
      sig.forEach(s => { if (s) set.add(s) })
    } else {
      set.add(sig)
    }
    const arr = Array.from(set).slice(-300)
    localStorage.setItem(DELETED_SIGS_KEY, JSON.stringify(arr))
  } catch { }
}

function isDeletedMessageText(text) {
  if (!text) return false
  const lower = String(text).trim().toLowerCase()
  return (
    lower === 'this message was deleted' ||
    lower === 'this message was deleted.' ||
    lower === 'you deleted this message' ||
    lower === 'you deleted this message.' ||
    lower === 'message deleted' ||
    lower.includes('this message was deleted') ||
    lower.includes('unsent a message')
  )
}

const OTP_REGEX = /(?:otp|code|pin|verification|passcode|security\s+code|auth|login|is|use)[^0-9]{0,20}\b(\d{4,8})\b|\b(\d{4,8})\b[^0-9]{0,20}(?:is\s+your|verification|otp|code|passcode)/i

export function extractOtpFromText(str) {
  if (!str) return null
  const m = String(str).match(OTP_REGEX)
  if (!m) return null
  return m[1] || m[2] || null
}

const SCAM_PATTERNS = [
  { regex: /\b(?:account\s+(?:has\s+been\s+)?(?:suspended|blocked|frozen|locked|deactivated)|kyc\s+(?:expired|update\s+immediately|suspended)|pan\s+card\s+blocked)\b/i, reason: 'Urgent Account / KYC Suspension Phishing' },
  { regex: /\b(?:bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|rb\.gy)\/[a-z0-9_-]+/i, reason: 'Masked Short-Link in Message' },
  { regex: /https?:\/\/[^\s/]+\.(?:xyz|top|buzz|club|icu|loan|work|click|gq|tk)\b/i, reason: 'High-Risk Suspicious Domain Link' },
  { regex: /\b(?:won\s+(?:a\s+)?(?:lottery|prize|jackpot|iphone|cash\s+reward)|claim\s+your\s+(?:prize|reward|refund)\s+(?:now|immediately))\b/i, reason: 'Fake Prize / Lottery Scam' },
  { regex: /\b(?:parcel\s+(?:on\s+hold|detained|customs\s+fee)|delivery\s+failed.*update\s+address.*https?:\/\/)\b/i, reason: 'Fake Parcel / Delivery Fee Scam' },
  { regex: /\b(?:share\s+your\s+(?:otp|pin|password|cvv)|never\s+share.*(?:fraud|scam))\b/i, reason: 'Sensitive Credential / OTP Alert' },
]

export function detectScamRisk(str) {
  if (!str) return null
  const text = String(str)
  for (const p of SCAM_PATTERNS) {
    if (p.regex.test(text)) return p.reason
  }
  return null
}

function formatRecord(notif, installedApps = []) {
  const pkg = notif.packageId || notif.packageName || ''
  const matchedApp = installedApps.find(a => a.packageId === notif.appKey) || installedApps.find(a => a.packageId === pkg || a.id === pkg)
  const resolvedAppName = matchedApp?.label || matchedApp?.name || notif.appName || ''
  const theme = getAppTheme(pkg, resolvedAppName)
  const ts = notif.timestamp || notif.postTime || Date.now()
  const dt = new Date(ts)
  const rawTitle = (notif.title || '').trim()
  const rawText = (notif.text || notif.message || '').trim()
  const otpCode = notif.otpCode || extractOtpFromText(`${rawTitle} ${rawText}`)
  const scamRisk = notif.scamRisk || detectScamRisk(`${rawTitle} ${rawText}`)

  return {
    id: notif.id || `${ts}_${Math.random().toString(36).substring(2, 7)}`,
    key: notif.key || String(ts),
    packageId: pkg,
    appKey: notif.appKey || null,
    appName: resolvedAppName || theme.name,
    title: rawTitle || theme.name,
    text: rawText || 'New notification received',
    rawSig: notif.rawSig || `${pkg}|${rawTitle}|${rawText}`,
    time: notif.time || formatClock(dt),
    date: notif.date || dt.toLocaleDateString([], { month: 'short', day: 'numeric' }),
    timestamp: ts,
    postTime: notif.postTime || ts,
    color: theme.color,
    glow: theme.glow,
    icon: theme.icon,
    deletedBySender: !!notif.deletedBySender,
    dismissedFromSystem: !!notif.dismissedFromSystem,
    canReply: !!notif.canReply,
    otpCode: otpCode || null,
    scamRisk: scamRisk || null,
  }
}

function cloneUserOf(item) {
  const user = /^(\d+)\|/.exec(String(item?.key || ''))?.[1]
  return user && user !== '0' ? user : null
}

export function notificationAppId(item, installedApps = useAppsStore.getState().installedApps) {
  if (item?.appKey) return item.appKey
  const pkg = item?.packageId || item?.packageName || ''
  const user = cloneUserOf(item)
  if (!user || !pkg || pkg.includes('__u')) return pkg
  const clones = (installedApps || []).map(a => a?.packageId).filter(id => id?.startsWith(`${pkg}__u`))
  if (clones.includes(`${pkg}__u${user}`)) return `${pkg}__u${user}`
  return clones.length === 1 ? clones[0] : pkg
}

export function isNotificationHidden(item, lockedApps = useAppStore.getState().lockedApps, installedApps = useAppsStore.getState().installedApps) {
  if (!Array.isArray(lockedApps) || lockedApps.length === 0) return false
  const id = notificationAppId(item, installedApps)
  if (lockedApps.includes(id)) return true
  if (item?.appKey) return false
  const pkg = item?.packageId || item?.packageName || ''
  return id === pkg && Boolean(cloneUserOf(item)) && lockedApps.some(locked => locked.startsWith(`${pkg}__u`))
}

function withVisible(archive) {
  const { lockedApps } = useAppStore.getState()
  const { installedApps } = useAppsStore.getState()
  const hidden = (item) => isNotificationHidden(item, lockedApps, installedApps)
  return { archive, history: archive.some(hidden) ? archive.filter(item => !hidden(item)) : archive }
}

let activeNotificationTimer = null

export const useNotificationStore = create((set, get) => ({
  ...withVisible(loadSavedHistory()),
  activeNotification: null,
  activeGlow: null,

  syncNativeArchive: (nativeList, installedApps = []) => {
    if (!Array.isArray(nativeList) || nativeList.length === 0) return

    const clearedAt = getClearedAt()
    const deletedSigs = getDeletedSigs()
    const existing = get().archive
    const bySignature = new Map()

    for (const item of existing) {
      const sig = `${item.packageId}|${item.title}|${item.text}`
      bySignature.set(sig, item)
      if (item.rawSig) bySignature.set(item.rawSig, item)
      if (item.id) bySignature.set(item.id, item)
    }

    let changed = false
    const merged = [...existing]

    for (const raw of nativeList) {
      const pkg = raw.packageId || raw.packageName || ''
      const title = (raw.title || '').trim()
      const text = (raw.text || '').trim()
      if (!pkg && !title && !text) continue

      const itemTs = Math.max(raw.timestamp || 0, raw.postTime || 0)
      if (clearedAt > 0 && itemTs > 0 && itemTs <= clearedAt) {
        continue
      }

      if (isDeletedMessageText(text)) {
        const matchIdx = merged.findIndex(
          m => m.packageId === pkg && (!title || m.title === title || m.title.includes(title) || title.includes(m.title))
        )
        if (matchIdx !== -1 && !merged[matchIdx].deletedBySender) {
          merged[matchIdx] = { ...merged[matchIdx], deletedBySender: true }
          changed = true
        }
        continue
      }

      const formatted = formatRecord(raw, installedApps)
      const sig = `${pkg}|${title}|${text}`
      const formattedSig = `${pkg}|${formatted.title}|${formatted.text}`
      if (
        deletedSigs.has(sig) ||
        deletedSigs.has(formattedSig) ||
        (raw.id && deletedSigs.has(raw.id)) ||
        deletedSigs.has(formatted.id)
      ) {
        continue
      }

      const found = bySignature.get(sig) || bySignature.get(formattedSig) || (raw.id ? bySignature.get(raw.id) : null)
      if (found) {
        if ((raw.deletedBySender && !found.deletedBySender) || (raw.dismissedFromSystem && !found.dismissedFromSystem)) {
          const idx = merged.findIndex(m => m.id === found.id)
          if (idx !== -1) {
            merged[idx] = {
              ...merged[idx],
              deletedBySender: found.deletedBySender || !!raw.deletedBySender,
              dismissedFromSystem: found.dismissedFromSystem || !!raw.dismissedFromSystem,
            }
            changed = true
          }
        }
      } else {
        merged.push(formatted)
        bySignature.set(sig, formatted)
        bySignature.set(formattedSig, formatted)
        if (formatted.id) bySignature.set(formatted.id, formatted)
        changed = true
      }
    }

    if (changed) {
      merged.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      const trimmed = merged.slice(0, MAX_HISTORY)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed))
      } catch { }
      set(withVisible(trimmed))
    }
  },

  recordNotification: (notif, options = { popBanner: true }) => {
    if (!notif) return

    const pkg = notif.packageId || notif.packageName || ''
    const title = (notif.title || '').trim()
    const text = (notif.text || notif.message || '').trim()

    if (!pkg && !title && !text) return

    const existing = get().archive
    const now = Date.now()

    if (isDeletedMessageText(text)) {
      const matchIdx = existing.findIndex(
        item => item.packageId === pkg && (!title || item.title === title || item.title.includes(title) || title.includes(item.title))
      )
      if (matchIdx !== -1) {
        const updated = [...existing]
        updated[matchIdx] = { ...updated[matchIdx], deletedBySender: true }
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
        } catch { }
        set(withVisible(updated))
        return
      }
    }

    const duplicateIdx = existing.slice(0, 25).findIndex(
      item => item.packageId === pkg && item.title === title && item.text === text && Math.abs(now - (item.timestamp || 0)) < 60000
    )
    if (duplicateIdx !== -1) {
      if (notif.deletedBySender && !existing[duplicateIdx].deletedBySender) {
        const updated = [...existing]
        updated[duplicateIdx] = { ...updated[duplicateIdx], deletedBySender: true }
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
        } catch { }
        set(withVisible(updated))
      }
      return
    }

    const record = formatRecord({ ...notif, title, text, timestamp: now }, [])

    const updated = [record, ...existing].slice(0, MAX_HISTORY)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    } catch { }

    let popupsEnabled = true
    try {
      popupsEnabled = localStorage.getItem('iris_notif_popups_enabled') !== 'false'
    } catch { }

    if (options?.popBanner !== false && popupsEnabled && !isNotificationHidden(record)) {
      set({
        ...withVisible(updated),
        activeNotification: record,
        activeGlow: { color: record.color, glow: record.glow }
      })

      if (activeNotificationTimer) clearTimeout(activeNotificationTimer)
      activeNotificationTimer = setTimeout(() => {
        set({ activeNotification: null, activeGlow: null })
        activeNotificationTimer = null
      }, 4500)
    } else {
      set(withVisible(updated))
    }
  },

  dismissActive: () => {
    if (activeNotificationTimer) {
      clearTimeout(activeNotificationTimer)
      activeNotificationTimer = null
    }
    set({ activeNotification: null, activeGlow: null })
  },

  deleteHistoryItem: (id) => {
    if (!id) return
    const current = get().archive
    const target = current.find(item => item.id === id)
    const targetSig = target ? `${target.packageId}|${target.title}|${target.text}` : null
    const targetRawSig = target?.rawSig || null

    const next = current.filter(item => {
      if (item.id === id) return false
      if (targetSig && `${item.packageId}|${item.title}|${item.text}` === targetSig && Math.abs((item.timestamp || 0) - (target.timestamp || 0)) < 60000) return false
      return true
    })

    const active = get().activeNotification
    const clearActive = active && active.id === id
    set(clearActive ? { ...withVisible(next), activeNotification: null, activeGlow: null } : withVisible(next))

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch { }

    if (target) {
      addDeletedSig([id, target.id, targetSig, targetRawSig])
      deleteArchivedNotification(target.id)
      if (targetRawSig && targetRawSig !== target.id) {
        deleteArchivedNotification(targetRawSig)
      }
      if (targetSig && targetSig !== targetRawSig) {
        deleteArchivedNotification(targetSig)
      }
    } else {
      addDeletedSig(id)
      deleteArchivedNotification(id)
    }
  },

  clearHistory: () => {
    if (activeNotificationTimer) {
      clearTimeout(activeNotificationTimer)
      activeNotificationTimer = null
    }
    const now = Date.now()
    const kept = get().archive.filter(item => isNotificationHidden(item))
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(kept))
      localStorage.setItem(CLEARED_AT_KEY, String(now))
      localStorage.setItem(DELETED_SIGS_KEY, '[]')
    } catch { }
    set({ ...withVisible(kept), activeNotification: null, activeGlow: null })
    clearArchivedNotifications()
  }
}))

export default useNotificationStore

const refreshVisible = () => {
  const { archive, activeNotification, dismissActive } = useNotificationStore.getState()
  useNotificationStore.setState(withVisible(archive))
  if (activeNotification && isNotificationHidden(activeNotification)) dismissActive()
}
useAppStore.subscribe((s, prev) => { if (s.lockedApps !== prev.lockedApps) refreshVisible() })
useAppsStore.subscribe((s, prev) => { if (s.installedApps !== prev.installedApps && useAppStore.getState().lockedApps.length > 0) refreshVisible() })

if (typeof window !== 'undefined') {
  window.addEventListener('IRIS_SECURE_VAULT_HYDRATED', () => {
    const saved = loadSavedHistory()
    if (saved.length === 0) return
    useNotificationStore.setState((s) => {
      const known = new Set(s.archive.map((n) => n.id))
      return withVisible([...s.archive, ...saved.filter((n) => n && !known.has(n.id))].slice(0, MAX_HISTORY))
    })
  }, { once: true })
}
