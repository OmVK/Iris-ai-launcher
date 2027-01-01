import { useEffect, useRef, useState } from 'react'
import PowerSaveManager from '../utils/PowerSaveManager'

export const LOADERS = {
  widgets: () => import('../pages/Widgets'),
  assistant: () => import('../pages/Assistant'),
  iris_tools: () => import('../pages/IrisTools'),
  settings: () => import('../pages/Settings'),
}
const FRESH_PAGES = ['iris_tools', 'settings']
const COLD = { widgets: false, assistant: false, iris_tools: false, settings: false }
const KEEP_MS = { HIGH: 600000, MEDIUM: 60000, LOW: 15000 }

const whenIdle = (task, timeout) => {
  if (typeof requestIdleCallback !== 'function') {
    const timer = setTimeout(task, 1500)
    return () => clearTimeout(timer)
  }
  const id = requestIdleCallback(task, { timeout })
  return () => cancelIdleCallback(id)
}

export default function useWarmPages({ activePage, leavingPage, isAppActive, powerSaveMode }) {
  const [warm, setWarm] = useState(COLD)
  const [visits, setVisits] = useState({ iris_tools: 0, settings: 0 })
  const used = useRef(new Set())
  const resting = isAppActive && activePage === 'home' && !leavingPage
  const nextPage = Object.keys(LOADERS).find(page => !warm[page])

  useEffect(() => {
    if (!(activePage in COLD)) return
    if (FRESH_PAGES.includes(activePage)) {
      used.current.add(activePage)
      if (PowerSaveManager.getEffectiveTier() === 'LOW') return
    }
    setWarm(prev => (prev[activePage] ? prev : { ...prev, [activePage]: true }))
  }, [activePage])

  useEffect(() => {
    if (!resting || !nextPage || PowerSaveManager.getEffectiveTier() === 'LOW') return undefined
    let cancelIdle = null
    let cancelled = false
    const timer = setTimeout(() => {
      cancelIdle = whenIdle(() => {
        LOADERS[nextPage]()
          .then(() => { if (!cancelled) setWarm(prev => ({ ...prev, [nextPage]: true })) })
          .catch(() => {})
      }, 6000)
    }, 500)
    return () => {
      cancelled = true
      clearTimeout(timer)
      cancelIdle?.()
    }
  }, [resting, nextPage, powerSaveMode])

  useEffect(() => {
    if (leavingPage) return undefined
    const closed = [...used.current].filter(page => page !== activePage)
    if (!closed.length) return undefined
    return whenIdle(() => {
      closed.forEach(page => used.current.delete(page))
      setVisits(prev => closed.reduce((next, page) => ({ ...next, [page]: next[page] + 1 }), prev))
    }, 1000)
  }, [activePage, leavingPage])

  useEffect(() => {
    const rest = () => { if (document.hidden || !isAppActive) setWarm(COLD) }
    window.addEventListener('iris-memory-trim', rest)
    const timer = isAppActive ? null : setTimeout(rest, KEEP_MS[PowerSaveManager.getEffectiveTier()] || 15000)
    return () => {
      window.removeEventListener('iris-memory-trim', rest)
      clearTimeout(timer)
    }
  }, [isAppActive])

  return { warm, visits }
}
