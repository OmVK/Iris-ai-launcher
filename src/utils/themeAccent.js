const COLOR_MAP = {
  cyan: ['0, 219, 231', '#00dbe7', '#00f2ff'],
  pink: ['255, 0, 127', '#ff007f', '#ff3399'],
  green: ['57, 255, 20', '#39ff14', '#66ff4d'],
  amber: ['255, 170, 0', '#ffaa00', '#ffbb33'],
  purple: ['157, 78, 223', '#9d4edf', '#b380ff'],
  red: ['255, 23, 68', '#ff1744', '#ff4d6a'],
}

const NATIVE_ICON = /\/__iris_icon__\/[^?]+(\?v=\w+)?$/

export function accentColors(themeColor, dynamicPalette) {
  return dynamicPalette?.primaryRgb
    ? [dynamicPalette.primaryRgb, dynamicPalette.primary, dynamicPalette.secondary]
    : (COLOR_MAP[themeColor] || COLOR_MAP.cyan)
}

export function accentHex(themeColor, dynamicPalette) {
  const channels = String(accentColors(themeColor, dynamicPalette)[0]).split(',').map(n => Math.max(0, Math.min(255, Math.round(Number(n)))))
  if (channels.length !== 3 || channels.some(Number.isNaN)) return '00dbe7'
  return channels.map(n => n.toString(16).padStart(2, '0')).join('')
}

export function themedIconSrc(icon, theme, hex) {
  return String(theme).toUpperCase() === 'THEMED' && typeof icon === 'string' && NATIVE_ICON.test(icon) ? `${icon}${icon.includes('?') ? '&' : '?'}tint=${hex}` : icon
}
