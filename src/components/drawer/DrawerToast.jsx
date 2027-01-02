import { createPortal } from 'react-dom'

export default function DrawerToast({ text, above }) {
  const view = (
    <div role="status" aria-live="polite" className="fixed top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none">
      <div data-drawer-toast className="glass-surface border border-primary-fixed-dim/40 px-5 py-2.5 rounded-lg flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(var(--primary-rgb),0.4)] animate-in zoom-in-95 duration-200 bg-[#020617]/95">
        <span className="material-symbols-outlined text-primary-fixed-dim text-xs animate-spin animate-iris-rotate">settings_backup_restore</span>
        <span className="font-mono-data text-[11px] font-bold text-primary-fixed-dim tracking-widest uppercase">{text}</span>
      </div>
    </div>
  )
  const root = above && document.querySelector('[data-app-root]')
  return root ? createPortal(view, root) : view
}
