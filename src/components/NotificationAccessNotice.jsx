import { useEffect, useState } from 'react'
import { isNative, isNotificationAccessGranted, requestNotificationAccess } from './LauncherPlugin'

export default function NotificationAccessNotice() {
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    if (!isNative) return undefined
    const check = async () => {
      if (!document.hidden) setMissing(!(await isNotificationAccessGranted()))
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  if (!missing) return null
  return (
    <button type="button" onClick={requestNotificationAccess} className="w-full p-2 rounded border border-amber/40 bg-amber/10 text-amber text-[10.5px] font-bold text-left flex items-center gap-2">
      <span className="material-symbols-outlined text-sm">notifications_off</span>
      Notification access is off. Tap to allow it.
    </button>
  )
}
