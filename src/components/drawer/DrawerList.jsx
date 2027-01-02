import React from 'react'
import DrawerIcon from './DrawerIcon'

const LIST_FRAME = 'max-w-xl mx-auto mt-6 flex flex-col gap-2 bg-transparent rounded-xl border border-outline-variant/15 p-2 font-mono-data'
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const SAMPLES = [1, 2].map(n => ({ key: n, label: 'App', storageSize: '100 MB', cat: 'SYSTEM', icon: BLANK }))

function ListRow({ app, far = false, drawerIconSize, drawerTextSize, globalIconTheme, iconShape, onContextMenu, onAppClick }) {
  return (
    <div
      onContextMenu={onContextMenu && ((e) => onContextMenu(e, app))}
      onClick={onAppClick && ((e) => onAppClick(e, app))}
      style={far ? { contentVisibility: 'auto', containIntrinsicSize: 'auto 66px' } : undefined}
      className="drawer-app-item app-icon-item flex items-center justify-between p-3 rounded-lg border transition-colors cursor-pointer border-transparent hover:border-primary-fixed-dim/20 hover:bg-primary-fixed-dim/5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <DrawerIcon app={app} size={40 * (drawerIconSize / 100)} iconTheme={globalIconTheme} iconShape={iconShape} lazy={far} />
        <div className="flex flex-col min-w-0">
          <span data-row-name className="font-bold text-white" style={{ fontSize: `${12 * (drawerTextSize / 100)}px` }}>
            {app.label}
          </span>
          <span data-row-package className="text-[10px] text-on-surface-variant/40 mt-0.5 truncate">{app.packageId || 'app'}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 whitespace-nowrap text-[10px] text-on-surface-variant/65">
        <span data-row-size>{app.storageSize}</span>
        <span data-row-tag className="bg-primary-fixed-dim/10 border border-primary-fixed-dim/20 text-primary-fixed-dim px-2 py-0.5 rounded text-[10px] font-bold tracking-wider">{app.cat}</span>
      </div>
    </div>
  )
}

export function ListSample(look) {
  return (
    <div data-list-sample aria-hidden="true" className={`${LIST_FRAME} invisible pointer-events-none`}>
      {SAMPLES.map(app => <ListRow key={app.key} app={app} {...look} />)}
    </div>
  )
}

function DrawerList({ filteredApps, drawerIconSize, drawerTextSize, globalIconTheme, onContextMenu, onAppClick, iconShape = 'system' }) {
  return (
    <div className={LIST_FRAME}>
      {filteredApps.map((app, index) => (
        <ListRow
          key={app.packageId} app={app} far={index >= 25}
          drawerIconSize={drawerIconSize} drawerTextSize={drawerTextSize} globalIconTheme={globalIconTheme} iconShape={iconShape}
          onContextMenu={onContextMenu} onAppClick={onAppClick}
        />
      ))}
      {filteredApps.length === 0 && (
        <div className="py-20 text-center text-xs text-on-surface-variant/40 italic">No apps found</div>
      )}
    </div>
  )
}

export default React.memo(DrawerList)
