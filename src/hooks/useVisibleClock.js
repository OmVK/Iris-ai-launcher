import { useEffect, useState } from 'react'
import { useAppStore } from '../stores/appStore'

export default function useVisibleClock(page = 'widgets') {
  const [time, setTime] = useState(() => new Date())
  const visible = useAppStore((s) => s.isAppActive && s.activePage === page)

  useEffect(() => {
    if (!visible) return undefined
    setTime(new Date())
    const timer = setInterval(() => {
      if (!document.hidden) setTime(new Date())
    }, 1000)
    return () => clearInterval(timer)
  }, [visible])

  return time
}
