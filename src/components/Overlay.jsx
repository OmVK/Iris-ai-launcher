import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { registerOpenPicker } from '../utils/openPicker'

const stop = (e) => e.stopPropagation()

export default function Overlay({ onClose, dim = true, dimRef, children }) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => registerOpenPicker(() => onCloseRef.current()), [])

  return createPortal(
    <div
      className="fixed inset-0 z-[9998]"
      onClick={stop}
      onContextMenu={stop}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onTouchCancel={stop}
      onMouseDown={stop}
      onMouseUp={stop}
    >
      <div
        ref={dimRef}
        className={`absolute inset-0 ${dim ? 'bg-black/70' : 'bg-transparent'}`}
        onClick={onClose}
        onContextMenu={(e) => { e.preventDefault(); onClose() }}
      />
      {children}
    </div>,
    document.body
  )
}
