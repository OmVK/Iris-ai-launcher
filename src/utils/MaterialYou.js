function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  let h, s, l = (max + min) / 2
  if (max === min) { h = s = 0 } else {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break
      case g: h = ((b - r) / d + 2) / 6; break
      case b: h = ((r - g) / d + 4) / 6; break
    }
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]
}

function hslToRgb(h, s, l) {
  h /= 360; s /= 100; l /= 100
  let r, g, b
  if (s === 0) { r = g = b = l } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1; if (t > 1) t -= 1
      if (t < 1 / 6) return p + (q - p) * 6 * t
      if (t < 1 / 2) return q
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
      return p
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    r = hue2rgb(p, q, h + 1 / 3)
    g = hue2rgb(p, q, h)
    b = hue2rgb(p, q, h - 1 / 3)
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)]
}

const toHex = (rgb) => `#${rgb.map(c => c.toString(16).padStart(2, '0')).join('')}`

export function paletteFromHue(h, s = 80, l = 60) {
  const primary = hslToRgb(h, s, l)
  return { primary: toHex(primary), secondary: toHex(hslToRgb(h, s, Math.min(l + 12, 85))), primaryRgb: primary.join(', ') }
}

export function pickAccent(colorBuckets) {
  let best = null
  for (const [key, count] of Object.entries(colorBuckets)) {
    const [h, s, l] = rgbToHsl(...key.split(',').map(Number))
    const score = count * s
    if (s >= 15 && (!best || score > best.score)) best = { h, s, l, score }
  }
  return best ? paletteFromHue(best.h, Math.max(best.s, 55), Math.min(Math.max(best.l, 55), 72)) : null
}

const WALLPAPER_HUES = { NEBULA: 248, AURORA: 160, OCEAN: 205, SUNSET: 14, FOREST: 130 }

async function getWallpaperPalette(wallpaper, photoUrl) {
  if (photoUrl) return extractColorsFromImage(photoUrl)
  return wallpaper in WALLPAPER_HUES ? paletteFromHue(WALLPAPER_HUES[wallpaper]) : null
}

function extractColorsFromImage(imageUrl) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const canvas = document.createElement('canvas')
      const size = 64
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, size, size)
      const imageData = ctx.getImageData(0, 0, size, size)
      const pixels = imageData.data

      const colorBuckets = {}
      const step = 4
      for (let i = 0; i < pixels.length; i += step * 4) {
        const r = pixels[i]
        const g = pixels[i + 1]
        const b = pixels[i + 2]
        const a = pixels[i + 3]
        if (a < 128) continue
        const brightness = (r + g + b) / 3
        if (brightness < 20 || brightness > 240) continue
        const key = [r, g, b].map(c => Math.min(255, Math.round(c / 32) * 32)).join(',')
        colorBuckets[key] = (colorBuckets[key] || 0) + 1
      }
      resolve(pickAccent(colorBuckets))
    }
    img.onerror = () => resolve(null)
    img.src = imageUrl
  })
}

const DYNAMIC_COLOR_KEY = 'dynamic_color_enabled'
const DYNAMIC_COLORS_KEY = 'dynamic_colors'

function isDynamicColorEnabled() {
  try { return localStorage.getItem(DYNAMIC_COLOR_KEY) === 'true' } catch { return false }
}

function setDynamicColorEnabled(enabled) {
  try { localStorage.setItem(DYNAMIC_COLOR_KEY, String(enabled)) } catch {}
}

function getCachedColors() {
  try {
    const raw = localStorage.getItem(DYNAMIC_COLORS_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

function cacheColors(colors) {
  try {
    if (colors) localStorage.setItem(DYNAMIC_COLORS_KEY, JSON.stringify(colors))
    else localStorage.removeItem(DYNAMIC_COLORS_KEY)
  } catch {}
}

export default {
  rgbToHsl,
  hslToRgb,
  extractColorsFromImage,
  getWallpaperPalette,
  isDynamicColorEnabled,
  setDynamicColorEnabled,
  getCachedColors,
  cacheColors,
}
