import useIconSrc from '../../hooks/useIconSrc'
import { getIconContainerStyle } from '../../utils/IconShapeMask'

export default function ArcAppIcon({ icon, label, size = 36, iconTheme = 'DEFAULT' }) {
  const iconSrc = useIconSrc(iconTheme)
  const isImage = icon && typeof icon === 'string' && (icon.startsWith('data:') || icon.startsWith('http') || icon.startsWith('/'))
  const activeTheme = (iconTheme || 'DEFAULT').toUpperCase()
  const shapeStyle = getIconContainerStyle(activeTheme, size)

  return (
    <div
      style={shapeStyle}
      className={`glass-icon-container flex items-center justify-center relative transition-all duration-200 icon-theme-${activeTheme.toLowerCase()} overflow-hidden flex-shrink-0 border border-primary-fixed/20 shadow-sm`}
    >
      {isImage ? (
        <img
          src={iconSrc(icon)}
          alt={label || ''}
          className="w-[72%] h-[72%] object-contain rounded-md drop-shadow-sm"
          loading="lazy"
        />
      ) : (
        <span
          className="material-symbols-outlined text-primary-fixed"
          style={{ fontSize: `${Math.round(size * 0.52)}px` }}
        >
          {icon || 'apps'}
        </span>
      )}
    </div>
  )
}
