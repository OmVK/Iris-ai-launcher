export function toArgb(color) {
  const parts = String(color).match(/[\d.]+/g)
  if (!parts || parts.length < 3) return 0
  const [r, g, b, a = 1] = parts.map(Number)
  return (Math.round(Math.min(1, a) * 255) << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)
}

export function cornerOf(value, width) {
  const size = parseFloat(value) || 0
  return String(value).trim().endsWith('%') ? (width * size) / 100 : size
}

export function blurOf(filter) {
  const found = /blur\(([\d.]+)px\)/.exec(String(filter))
  return found ? Number(found[1]) : 0
}

export function alphaOf(color) {
  const parts = String(color).match(/[\d.]+/g)
  return parts && parts.length > 3 ? Math.min(1, Number(parts[3])) : 1
}

export function drawerSwipes(gestures, { matching, pages }) {
  return ['swipe_up', 'swipe_down', 'swipe_left', 'swipe_right'].filter(name => {
    if (gestures[name]?.action !== 'open_drawer') return false
    const sideways = name === 'swipe_left' || name === 'swipe_right'
    return matching ? !(sideways && pages > 1) : name === 'swipe_up'
  })
}

export function barBox({ rect, radius, naturalHeight, fill }, k) {
  const squash = naturalHeight ? rect.height / naturalHeight : 1
  return {
    left: Math.round(rect.left * k),
    top: Math.round(rect.top * k),
    right: Math.round(rect.right * k),
    bottom: Math.round(rect.bottom * k),
    radius: Math.round(radius * squash * k),
    clear: +(1 - alphaOf(fill)).toFixed(3),
  }
}
