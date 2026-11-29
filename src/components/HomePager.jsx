import { useState, useRef, useCallback, useEffect } from 'react'
import { animateSpring, rubberBandDamp, SPRING_PRESETS } from '../utils/springPhysics'

export default function HomePager({ pages, activePage, onPageChange, className = '', children }) {
  const totalPages = Math.max(1, pages?.length || 1)
  const initialIdx = typeof activePage === 'number' ? Math.max(0, Math.min(totalPages - 1, activePage - 1)) : 0
  const [currentPage, setCurrentPage] = useState(initialIdx)
  const trackRef = useRef(null)
  const wrapperRef = useRef(null)
  const touchStartRef = useRef(null)
  const lastXRef = useRef(0)
  const lastTimeRef = useRef(0)
  const velocityRef = useRef(0)
  const currentXRef = useRef(0)
  const cancelSpringRef = useRef(null)

  useEffect(() => {
    if (typeof activePage === 'number') {
      const targetIdx = Math.max(0, Math.min(totalPages - 1, activePage - 1))
      if (targetIdx !== currentPage) setCurrentPage(targetIdx)
    }
  }, [activePage, totalPages, currentPage])

  const getPageWidth = useCallback(() => {
    return wrapperRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390)
  }, [])

  const applyTrackX = useCallback((px) => {
    currentXRef.current = px
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(${px.toFixed(2)}px, 0, 0)`
    }
  }, [])

  const snapToPage = useCallback((idx, initialVel = 0) => {
    const clamped = Math.max(0, Math.min(totalPages - 1, idx))
    const targetX = -clamped * getPageWidth()
    if (cancelSpringRef.current) cancelSpringRef.current()
    cancelSpringRef.current = animateSpring({
      from: currentXRef.current,
      to: targetX,
      velocity: initialVel,
      ...SPRING_PRESETS.sheet,
      onUpdate: (x) => applyTrackX(x),
      onComplete: () => {
        applyTrackX(targetX)
        cancelSpringRef.current = null
      },
    })
    if (clamped !== currentPage) {
      setCurrentPage(clamped)
      onPageChange?.(clamped + 1)
    }
  }, [totalPages, getPageWidth, applyTrackX, currentPage, onPageChange])

  useEffect(() => {
    applyTrackX(-currentPage * getPageWidth())
    return () => {
      if (cancelSpringRef.current) cancelSpringRef.current()
    }
  }, [currentPage, getPageWidth, applyTrackX])

  const getClientX = (e) => (e.touches?.[0]?.clientX ?? e.clientX)
  const getClientY = (e) => (e.touches?.[0]?.clientY ?? e.clientY)

  const handleStart = useCallback((e) => {
    if (totalPages <= 1) return
    const x = getClientX(e)
    const y = getClientY(e)
    if (x == null) return
    if (cancelSpringRef.current) {
      cancelSpringRef.current()
      cancelSpringRef.current = null
    }
    touchStartRef.current = { x, y, baseX: -currentPage * getPageWidth() }
    lastXRef.current = x
    lastTimeRef.current = performance.now()
    velocityRef.current = 0
  }, [totalPages, currentPage, getPageWidth])

  const handleMove = useCallback((e) => {
    if (!touchStartRef.current || totalPages <= 1) return
    const x = getClientX(e)
    const y = getClientY(e)
    if (x == null) return
    const dx = x - touchStartRef.current.x
    const dy = y - touchStartRef.current.y
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dx) < 12) return

    const now = performance.now()
    const dt = now - lastTimeRef.current
    if (dt >= 6) {
      velocityRef.current = ((x - lastXRef.current) / dt) * 1000
      lastXRef.current = x
      lastTimeRef.current = now
    }

    const w = getPageWidth()
    const minX = -(totalPages - 1) * w
    let nextX = touchStartRef.current.baseX + dx
    if (nextX > 0) nextX = rubberBandDamp(nextX, w * 0.55, 0.35)
    else if (nextX < minX) nextX = minX + rubberBandDamp(nextX - minX, w * 0.55, 0.35)
    applyTrackX(nextX)
  }, [totalPages, getPageWidth, applyTrackX])

  const handleEnd = useCallback(() => {
    if (!touchStartRef.current) return
    const w = getPageWidth()
    const dx = currentXRef.current - touchStartRef.current.baseX
    const vel = velocityRef.current
    touchStartRef.current = null

    let nextIdx = currentPage
    if (dx < -w * 0.22 || vel < -380) nextIdx = Math.min(totalPages - 1, currentPage + 1)
    else if (dx > w * 0.22 || vel > 380) nextIdx = Math.max(0, currentPage - 1)
    snapToPage(nextIdx, vel)
  }, [currentPage, totalPages, getPageWidth, snapToPage])

  const hasRenderablePages = Array.isArray(pages) && pages.some(p => p !== undefined && p !== null)

  return (
    <div ref={wrapperRef} className={`relative overflow-hidden ${className}`}>
      <div
        ref={trackRef}
        className="flex h-full will-change-transform"
        onTouchStart={handleStart}
        onTouchMove={handleMove}
        onTouchEnd={handleEnd}
        onTouchCancel={handleEnd}
      >
        {hasRenderablePages ? (
          pages.map((page, index) => (
            <div key={index} className="flex-shrink-0 w-full h-full" style={{ minWidth: '100%' }}>
              {page}
            </div>
          ))
        ) : (
          Array.from({ length: totalPages }).map((_, index) => (
            <div key={index} className="flex-shrink-0 w-full h-full" style={{ minWidth: '100%' }}>
              {index === currentPage ? children : null}
            </div>
          ))
        )}
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-2">
          {Array.from({ length: totalPages }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Page ${idx + 1}`}
              onClick={() => snapToPage(idx)}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === currentPage ? 'w-5 bg-primary-fixed-dim shadow-[0_0_8px_rgba(var(--primary-rgb),0.7)]' : 'w-1.5 bg-white/25'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
