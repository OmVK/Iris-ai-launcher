import { useEffect, useState } from 'react'
import { getAppShortcuts } from './LauncherPlugin'
import { openShortcutGuarded } from '../utils/lockedLaunch'

export default function AppShortcutList({ packageId, onDone, onError }) {
  const [shortcuts, setShortcuts] = useState([])

  useEffect(() => {
    let cancelled = false
    setShortcuts([])
    getAppShortcuts(packageId).then(list => { if (!cancelled) setShortcuts(list) })
    return () => { cancelled = true }
  }, [packageId])

  const handleLaunch = async (shortcut) => {
    onDone()
    const { launched, locked } = await openShortcutGuarded(packageId, shortcut.id)
    if (!launched && !locked) onError()
  }

  if (shortcuts.length === 0) return null

  return (
    <div className="border-b border-white/5 pb-1 mb-1">
      {shortcuts.map(shortcut => (
        <button
          key={shortcut.id}
          onClick={() => handleLaunch(shortcut)}
          className="w-full px-2.5 py-2 rounded flex items-center gap-2 hover:bg-primary-fixed-dim/15 text-left text-primary-fixed-dim"
        >
          {shortcut.icon
            ? <img src={shortcut.icon} className="w-5 h-5 object-contain rounded-full shrink-0" alt="" />
            : <span className="material-symbols-outlined text-xs">bolt</span>}
          <span className="line-clamp-2 min-w-0 break-words">{shortcut.label}</span>
        </button>
      ))}
    </div>
  )
}
