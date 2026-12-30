import useBadgeStore from '../stores/badgeStore'
import { useThemeStore } from '../stores/themeStore'

export default function NotificationDot({ packageIds }) {
  const style = useThemeStore(s => s.notificationDots)
  const count = useBadgeStore(s => packageIds.reduce((sum, id) => sum + (s.badgeCounts[id] || 0), 0))
  if (count === 0 || style === 'OFF') return null

  const showNumber = style === 'NUMBER'
  return (
    <div
      role="img"
      aria-label={`${count} ${count === 1 ? 'notification' : 'notifications'}`}
      style={{ transform: 'translateZ(12px)' }}
      className={`absolute -top-1 -right-1 z-10 rounded-full bg-primary-fixed-dim border border-[#020617] shadow-[0_0_8px_rgba(var(--primary-rgb),0.7)] pointer-events-none ${
        showNumber ? 'min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] leading-none font-bold font-mono-data text-[#020617]' : 'w-3 h-3'
      }`}
    >
      {showNumber && (count > 99 ? '99+' : count)}
    </div>
  )
}
