import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

const HAPTIC_ENABLED_KEY = 'haptic_enabled'
export const HAPTICS_CHANGED_EVENT = 'iris-haptics-changed'
const isNative = Capacitor.isNativePlatform()

function isEnabled() {
  try { return localStorage.getItem(HAPTIC_ENABLED_KEY) !== 'false' } catch { return true }
}

function setEnabled(enabled) {
  try { localStorage.setItem(HAPTIC_ENABLED_KEY, String(enabled)) } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(HAPTICS_CHANGED_EVENT))
}

function vibrate(pattern) {
  if (!isEnabled()) return
  try {
    if (navigator.vibrate) navigator.vibrate(pattern)
  } catch {}
}

function impact(style, fallbackMs) {
  if (!isEnabled()) return
  if (isNative) {
    Haptics.impact({ style }).catch(() => vibrate(fallbackMs))
    return
  }
  vibrate(fallbackMs)
}

function notify(type, fallbackPattern) {
  if (!isEnabled()) return
  if (isNative) {
    Haptics.notification({ type }).catch(() => vibrate(fallbackPattern))
    return
  }
  vibrate(fallbackPattern)
}

function selection() {
  if (!isEnabled()) return
  if (isNative) {
    Haptics.selectionStart().catch(() => {})
    Haptics.selectionChanged().catch(() => vibrate(6))
    Haptics.selectionEnd().catch(() => {})
    return
  }
  vibrate(6)
}

function light() { impact(ImpactStyle.Light, 10) }
function medium() { impact(ImpactStyle.Medium, 25) }
function heavy() { impact(ImpactStyle.Heavy, 50) }
function double() {
  if (!isEnabled()) return
  if (isNative) {
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    setTimeout(() => {
      if (isEnabled()) Haptics.impact({ style: ImpactStyle.Light }).catch(() => vibrate(10))
    }, 55)
    return
  }
  vibrate([10, 50, 10])
}
function success() { notify(NotificationType.Success, [10, 30, 10, 30, 50]) }
function error() { notify(NotificationType.Error, [50, 30, 50]) }
function warning() { notify(NotificationType.Warning, [30, 20, 30]) }

export default {
  isEnabled,
  setEnabled,
  vibrate,
  selection,
  light,
  medium,
  heavy,
  double,
  success,
  error,
  warning,
}
