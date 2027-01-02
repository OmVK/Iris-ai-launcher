import { useLayoutEffect, useRef } from 'react'
import AppGlyph from './AppGlyph'
import AppShortcutList from './AppShortcutList'
import Overlay from './Overlay'

const EDGE = 10

function MenuButton({ icon, label, onClick, tone = 'text-secondary-fixed-dim', className = 'text-on-surface-variant hover:text-white hover:bg-white/5' }) {
  return (
    <button onClick={onClick} className={`w-full px-2.5 py-2 rounded flex items-center gap-2 text-left ${className}`}>
      <span className={`material-symbols-outlined text-xs ${tone}`}>{icon}</span>
      <span>{label}</span>
    </button>
  )
}

function Menu({ menu, onRemoveFromHome, onToggleHomePlacement, onAddToFolder, onTakeOutOfFolder, onRename, onLockApp, onTriggerUninstall, onOpenAppInfo, onShortcutError, onClose }) {
  const { app, x, y } = menu
  const menuRef = useRef(null)

  useLayoutEffect(() => {
    const el = menuRef.current
    const keepOnScreen = () => {
      el.style.left = `${Math.max(EDGE, Math.min(x, window.innerWidth - el.offsetWidth - EDGE))}px`
      el.style.top = `${Math.max(EDGE, Math.min(y, window.innerHeight - el.offsetHeight - EDGE))}px`
    }
    keepOnScreen()
    const observer = new ResizeObserver(keepOnScreen)
    observer.observe(el)
    return () => observer.disconnect()
  }, [x, y])

  return (
    <Overlay onClose={onClose} dim={false}>
      <div
        ref={menuRef}
        data-app-menu
        className="absolute bg-[#020617]/95 border border-primary-fixed-dim/40 rounded-xl p-1.5 shadow-[0_0_25px_rgba(var(--primary-rgb),0.35)] w-48 max-h-[calc(100vh-20px)] overflow-y-auto no-scrollbar font-mono-data text-[11px] animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="px-2 py-1.5 border-b border-white/5 flex items-center gap-2 text-on-surface-variant mb-1">
          <div className="w-5 h-5 shrink-0 flex items-center justify-center"><AppGlyph app={app} symbolSize="14px" /></div>
          <span className="font-bold truncate uppercase text-primary-fixed-dim">{app.label}</span>
        </div>

        <AppShortcutList packageId={app.packageId} onDone={onClose} onError={onShortcutError} />

        {onToggleHomePlacement && (
          <MenuButton icon={app.isHome ? 'close' : 'add'} label={app.isHome ? 'Remove from Home' : 'Add to Home'} onClick={() => onToggleHomePlacement(app)} />
        )}
        {onTakeOutOfFolder && menu.folderId ? (
          <MenuButton icon="drive_file_move" label="Take out of folder" onClick={() => onTakeOutOfFolder(app)} />
        ) : onRemoveFromHome && (
          <MenuButton icon="close" label="Remove from Home" onClick={() => onRemoveFromHome(app)} />
        )}
        <MenuButton icon="create_new_folder" label={menu.folderId ? 'Move to folder' : 'Add to folder'} onClick={() => onAddToFolder(app)} />
        <MenuButton icon="edit" label="Rename" onClick={() => onRename(app)} />
        <MenuButton icon="lock" label="Secure Lock" tone="text-primary-fixed-dim" onClick={() => onLockApp(app)} />
        <MenuButton icon="delete" label="Uninstall app" tone="text-error" className="text-on-surface-variant hover:text-error hover:bg-error-container/10" onClick={() => onTriggerUninstall(app)} />
        <div className="border-t border-white/5 mt-1 pt-1">
          <MenuButton icon="info" label="App Info" tone="text-primary-fixed-dim" onClick={() => onOpenAppInfo(app)} />
        </div>
      </div>
    </Overlay>
  )
}

export default function AppContextMenu({ activeContextMenu, ...props }) {
  return activeContextMenu ? <Menu menu={activeContextMenu} {...props} /> : null
}
