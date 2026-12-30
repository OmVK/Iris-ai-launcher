import { Children, useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import HapticFeedback from '../utils/HapticFeedback'
import { registerOpenPicker } from '../utils/openPicker'

const stop = (e) => e.stopPropagation()

export default function ThemedSelect({ value, onChange, className = '', disabled = false, title, children, 'aria-label': ariaLabel }) {
  const [open, setOpen] = useState(false)
  const options = Children.toArray(children).map((child) => ({ value: child.props.value, label: child.props.children, short: child.props['data-short'] }))
  const selected = options.find((o) => String(o.value) === String(value)) || options[0]
  const label = ariaLabel || title
  const close = useCallback(() => setOpen(false), [])

  useEffect(() => (open ? registerOpenPicker(close) : undefined), [open, close])

  const pick = (next) => {
    HapticFeedback.light()
    setOpen(false)
    if (String(next) !== String(value)) onChange({ target: { value: next } })
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        title={title}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen(true) }}
        className={`inline-flex items-center justify-between gap-1 text-left ${className}`}
      >
        <span className="truncate">{selected?.short || selected?.label}</span>
        {!className.includes('appearance-none') && (
          <span className="material-symbols-outlined shrink-0 opacity-60" style={{ fontSize: 14 }}>expand_more</span>
        )}
      </button>
      {open && createPortal(
        <div
          className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/60 p-6"
          onClick={(e) => { e.stopPropagation(); close() }}
          onTouchStart={stop}
          onTouchMove={stop}
          onTouchEnd={stop}
          onPointerDown={stop}
        >
          <div
            role="listbox"
            aria-label={label}
            onClick={stop}
            className="w-full max-w-xs max-h-[70vh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#0f1420] py-2 text-sm text-white shadow-2xl"
            style={{ touchAction: 'pan-y' }}
          >
            {options.map((o) => {
              const active = String(o.value) === String(value)
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => pick(o.value)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2 text-left active:bg-white/10 ${active ? 'font-semibold text-primary-fixed-dim' : 'text-white/85'}`}
                >
                  <span className="min-w-0 break-words">{o.label}</span>
                  {active && <span className="material-symbols-outlined shrink-0" style={{ fontSize: 20 }}>check</span>}
                </button>
              )
            })}
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
