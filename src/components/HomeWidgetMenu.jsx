import { useEffect } from 'react'
import { setContextMenuOpen } from '../hooks/useAppGestures'
import Overlay from './Overlay'

const SIZES = [
  { icon: 'swap_horiz', label: 'Width', dw: 1, dh: 0 },
  { icon: 'swap_vert', label: 'Height', dw: 0, dh: 1 },
]

const STEP = 'w-9 h-9 rounded-lg border border-white/10 bg-white/5 text-primary-fixed-dim text-base active:scale-95 transition-transform disabled:opacity-30'

export default function HomeWidgetMenu({ widget, spot, columns, rows, onResize, onRemove, onClose }) {
  useEffect(() => {
    setContextMenuOpen(true)
    return () => setContextMenuOpen(false)
  }, [])

  return (
    <Overlay onClose={onClose} dim={false}>
      <div role="dialog" aria-label={`${widget.label} widget`} className="absolute left-1/2 bottom-28 -translate-x-1/2 w-64 p-3 space-y-2 rounded-2xl bg-[#020617]/95 border border-primary-fixed-dim/40 font-mono-data text-[11px] text-on-surface-variant shadow-[0_0_25px_rgba(var(--primary-rgb),0.35)]">
        <p className="font-bold uppercase text-primary-fixed-dim truncate">{widget.appLabel}: {widget.label}</p>
        {SIZES.map(({ icon, label, dw, dh }) => {
          const value = dw ? spot.w : spot.h
          const max = dw ? columns : rows
          return (
            <div key={label} className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sm text-secondary-fixed-dim">{icon}</span>
              <span className="flex-1">{label}</span>
              <button type="button" aria-label={`Smaller ${label.toLowerCase()}`} disabled={value <= 1} onClick={() => onResize({ w: spot.w - dw, h: spot.h - dh })} className={STEP}>−</button>
              <span className="w-5 text-center text-white">{value}</span>
              <button type="button" aria-label={`Bigger ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onResize({ w: spot.w + dw, h: spot.h + dh })} className={STEP}>+</button>
            </div>
          )
        })}
        <button type="button" onClick={onRemove} className="w-full py-2 rounded-lg border border-error/30 text-error active:scale-95 transition-transform">
          Remove from Home
        </button>
      </div>
    </Overlay>
  )
}
