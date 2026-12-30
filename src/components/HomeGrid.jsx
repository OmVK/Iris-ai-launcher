import useIconSrc from '../hooks/useIconSrc'
import { getIconContainerStyle } from '../utils/IconShapeMask'
import { IRIS_ICON_PACK } from '../utils/IrisIconPack'
import { HomeFolderTile } from './HomeScreenFolder'
import NotificationDot from './NotificationDot'
import HomeWidget from './HomeWidget'
import { GRID_GAP_X, GRID_GAP_Y, itemKey, rowsOnPage } from '../utils/homeLayout'

const HINT_STYLE = {
  move: 'border-primary-fixed-dim/70 bg-primary-fixed-dim/10',
  folder: 'border-primary-fixed-dim bg-primary-fixed-dim/25 scale-110',
  blocked: 'border-error/70 bg-error/10',
}

const cellStyle = (spot) => spot && {
  gridColumn: `${spot.c + 1} / span ${spot.w}`,
  gridRow: `${spot.r + 1} / span ${spot.h}`,
}

export const homeRowHeight = (iconSize, textSize, showLabels) =>
  Math.ceil(48 * (iconSize / 100) + (showLabels ? 6 + 15 * (textSize / 100) : 0))

export default function HomeGrid({
  items,
  onOpenFolder,
  globalIconTheme = 'DEFAULT',
  iconShape,
  showAppLabels,
  homeIconSize,
  homeTextSize,
  gridColumns,
  gridRows,
  handleAppClick,
  handleContextMenu,
  onWidgetMenu,
  page = 0,
  placements = null,
  hint = null,
  draggingKey = null,
}) {
  const iconSrc = useIconSrc(globalIconTheme)
  const iconPixel = 48 * (homeIconSize / 100)
  const fontPixel = 10 * (homeTextSize / 100)
  const activeTheme = (globalIconTheme || 'DEFAULT').toUpperCase()
  const shapeStyle = getIconContainerStyle(iconShape || activeTheme, iconPixel)
  const useVectorGlyph = activeTheme === 'GLYPH_ONLY' || activeTheme === 'RETRO' || activeTheme === 'SOLID'

  const dynamicGridStyle = {
    display: 'grid',
    gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
    gridTemplateRows: placements
      ? `repeat(${rowsOnPage(placements, page, gridRows)}, ${homeRowHeight(homeIconSize, homeTextSize, showAppLabels)}px)`
      : `repeat(${gridRows}, auto)`,
    gap: `${GRID_GAP_Y}px ${GRID_GAP_X}px`,
    alignItems: 'center',
    transform: draggingKey ? 'none' : 'perspective(1000px) rotateX(var(--home-tilt-y, 0deg)) rotateY(var(--home-tilt-x, 0deg))',
    transformStyle: 'preserve-3d',
    transition: 'transform 0.1s ease-out',
    willChange: 'transform'
  }

  return (
    <div
      data-home-grid={page}
      style={dynamicGridStyle}
      className="max-w-sm mx-auto w-full px-2 pb-4 pointer-events-none"
    >
      {hint && hint.p === page && (
        <div style={cellStyle(hint)} className={`self-stretch rounded-2xl border border-dashed transition-transform duration-150 ${HINT_STYLE[hint.mode]}`} />
      )}
      {items.map((app) => {
        const key = itemKey(app)
        const style = { ...cellStyle(placements?.[key]), ...(key === draggingKey && { opacity: 0.2 }) }
        if (app.widget) return <HomeWidget key={key} widget={app.widget} style={style} onContextMenu={onWidgetMenu} />
        if (app.folder) {
          return (
            <HomeFolderTile
              key={key}
              style={style}
              folder={app.folder}
              apps={app.apps}
              iconPixel={iconPixel}
              fontPixel={fontPixel}
              shapeStyle={shapeStyle}
              theme={activeTheme}
              showLabel={showAppLabels}
              onOpen={onOpenFolder}
            />
          )
        }
        const vectorGlyph = useVectorGlyph ? IRIS_ICON_PACK[app.packageId] : null
        const isImgIcon = app.icon && typeof app.icon === 'string' && (app.icon.startsWith('data:') || app.icon.startsWith('http') || app.icon.startsWith('/'))

        return (
          <div
            key={key}
            data-home-key={key}
            style={style}
            onContextMenu={(e) => handleContextMenu(e, app)}
            onClick={(e) => handleAppClick(e, app)}
            className="app-icon-item spring-press flex flex-col items-center gap-1.5 group cursor-pointer select-none relative pointer-events-auto"
          >
            <div className="relative">
            <div
              style={{
                ...shapeStyle,
                transform: 'translateZ(10px)',
              }}
              className={`flex items-center justify-center border transition-all duration-200 icon-theme-${activeTheme.toLowerCase()} glass-icon-container app-icon-hover-effect`}
            >
              {vectorGlyph ? (
                <div
                  style={{ width: `${iconPixel * 0.62}px`, height: `${iconPixel * 0.62}px` }}
                  className="flex items-center justify-center"
                >
                  {vectorGlyph}
                </div>
              ) : isImgIcon ? (
                <img
                  src={iconSrc(app.icon)}
                  loading="lazy"
                  style={{ width: `${iconPixel * 0.58}px`, height: `${iconPixel * 0.58}px` }}
                  draggable={false}
                  className="object-contain rounded-md"
                  alt=""
                />
              ) : (
                <span
                  style={{ fontSize: `${iconPixel * 0.45}px` }}
                  className="material-symbols-outlined transition-colors text-primary-fixed-dim/80 group-hover:text-primary-fixed-dim"
                >
                  {app.icon || 'apps'}
                </span>
              )}
            </div>
            <NotificationDot packageIds={[app.packageId]} />
            </div>
            {showAppLabels && (
              <span
                style={{
                  fontSize: `${fontPixel}px`,
                  color: activeTheme === 'RETRO' ? '#39ff14' : undefined,
                }}
                className="font-label-caps tracking-normal uppercase transition-colors text-center truncate w-full px-0.5 text-on-surface-variant/70 group-hover:text-primary-fixed-dim"
              >
                {app.label}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
