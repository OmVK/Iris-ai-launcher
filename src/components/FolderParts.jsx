import React from 'react'

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const isPicture = (icon) => typeof icon === 'string' && /^(data:|http|\/)/.test(icon)

export const FOLDER_SHEET = 'relative folder-sheet folder-flat glass-surface border border-primary-fixed-dim/40 rounded-[1.75rem] w-full max-w-[340px] m-6 p-5 max-h-[70vh] flex flex-col'
export const FOLDER_LIST = 'grid grid-cols-4 gap-y-4 gap-x-2 min-h-[8rem] content-start overflow-y-auto scroll-container flex-1 max-h-[50vh] pr-1'

export function FolderTitle({ children }) {
  return <h2 className="text-xl font-bold text-white tracking-wide">{children}</h2>
}

export function FolderButton({ icon, label, filled = false, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`p-2 rounded-full flex items-center justify-center transition-colors ${
        filled ? 'bg-primary-fixed-dim text-black' : 'bg-white/10 text-white hover:bg-white/20'
      }`}
    >
      <span className="material-symbols-outlined text-[18px]">{icon}</span>
    </button>
  )
}

export function FolderTile({ app, theme, iconSrc, onClick }) {
  return (
    <div onClick={onClick} className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-90 transition-transform group">
      <div data-tile-icon className={`w-12 h-12 rounded-2xl flex items-center justify-center bg-white/5 border border-white/10 group-hover:bg-white/10 transition-colors icon-theme-${theme.toLowerCase()}`}>
        {isPicture(app.icon) ? (
          <img src={iconSrc(app.icon)} className="w-8 h-8 object-contain rounded-md" alt="" />
        ) : (
          <span className="material-symbols-outlined text-white/80" style={{ fontSize: '24px' }}>{app.icon || 'rocket_launch'}</span>
        )}
      </div>
      <span data-tile-label className="text-[10.5px] text-white/70 font-medium truncate w-full text-center tracking-wide">{app.label}</span>
    </div>
  )
}

export function FolderEmpty() {
  return <div data-folder-empty className="col-span-4 py-12 text-center text-white/40 text-sm font-medium">Empty Folder</div>
}

export function FolderSample({ theme }) {
  const same = (src) => src
  return (
    <div data-folder-sample aria-hidden="true" className="fixed inset-0 invisible pointer-events-none flex items-center justify-center">
      <div className={FOLDER_SHEET}>
        <div className="flex items-center justify-between mb-4">
          <FolderTitle>Folder</FolderTitle>
          <div className="flex gap-2">
            <FolderButton icon="edit" label="Edit folder" />
            <FolderButton icon="close" label="Close folder" />
          </div>
        </div>
        <div className={FOLDER_LIST}>
          {[0, 1, 2, 3, 4].map(n => <FolderTile key={n} app={{ icon: BLANK, label: 'App' }} theme={theme} iconSrc={same} />)}
          <FolderEmpty />
        </div>
      </div>
    </div>
  )
}
