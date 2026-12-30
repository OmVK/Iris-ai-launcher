import useIconSrc from '../hooks/useIconSrc'
import { IRIS_ICON_PACK } from '../utils/IrisIconPack'

const VECTOR_THEMES = ['GLYPH_ONLY', 'RETRO', 'SOLID']

export default function AppGlyph({ app, theme = 'DEFAULT', symbolSize = '1.25rem' }) {
  const iconSrc = useIconSrc(theme)
  const vectorGlyph = VECTOR_THEMES.includes(theme.toUpperCase()) ? IRIS_ICON_PACK[app.packageId] : null
  if (vectorGlyph) return <div className="w-[70%] h-[70%] flex items-center justify-center">{vectorGlyph}</div>
  if (typeof app.icon === 'string' && /^(data:|http|\/)/.test(app.icon)) {
    return <img src={iconSrc(app.icon)} alt="" draggable={false} className="w-[70%] h-[70%] object-contain rounded" />
  }
  return <span className="material-symbols-outlined text-primary-fixed-dim" style={{ fontSize: symbolSize }}>{app.icon || 'apps'}</span>
}
