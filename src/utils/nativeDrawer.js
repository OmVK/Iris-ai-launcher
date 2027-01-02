import { registerPlugin } from '@capacitor/core'
import { create } from 'zustand'
import { isNative } from '../components/LauncherPlugin'
import { useThemeStore } from '../stores/themeStore'
import { toArgb } from './nativeDrawerMath'

const DRAWN_LAYOUTS = ['GRID', 'LIST', 'CATEGORIES']
const DRAWN_THEMES = ['DEFAULT', 'THEMED', 'CLASSIC']

export const NativeDrawer = registerPlugin('IrisDrawer')

const quiet = () => {}

export function callDrawer(method, data) {
  return NativeDrawer[method](data).catch(quiet)
}

const useNativeDrawerStore = create(() => ({ works: isNative }))

export function giveUpNativeDrawer() {
  console.warn('The native drawer could not open, using the web drawer')
  useNativeDrawerStore.setState({ works: false })
}

export function useNativeDrawerOn() {
  const works = useNativeDrawerStore(s => s.works)
  const fits = useThemeStore(s => DRAWN_LAYOUTS.includes(s.drawerLayout) && DRAWN_THEMES.includes(String(s.globalIconTheme || 'DEFAULT').toUpperCase()))
  return works && fits
}

const session = { on: false, closeAsked: false, busy: false }

export function setNativeDrawerSession(next) {
  Object.assign(session, next)
}

export function nativeDrawerSession() {
  return session
}

export function abandonNativeOpening() {
  if (!session.on || !session.busy) return false
  session.closeAsked = true
  callDrawer('settle', { open: false })
  return true
}

export function deviceScale(rootEl) {
  const width = rootEl?.getBoundingClientRect().width || window.innerWidth
  return (window.innerWidth * window.devicePixelRatio) / width
}

const pictures = new Map()

export function glyphPicture(name, size, color, weight = 400) {
  const key = `${name}|${size}|${color}|${weight}`
  if (pictures.has(key)) return pictures.get(key)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.font = `${weight} ${size}px "Material Symbols Outlined"`
  ctx.fillStyle = color
  const box = ctx.measureText(name)
  ctx.fillText(name, (size - box.width) / 2, size / 2 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2)
  const picture = canvas.toDataURL('image/png')
  if (document.fonts.check(ctx.font)) pictures.set(key, picture)
  return picture
}

export function textParts(el, from, k) {
  const parts = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const raw = walker.currentNode.textContent
    if (!raw.trim()) continue
    const parent = walker.currentNode.parentElement
    const css = getComputedStyle(parent)
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    const rect = range.getBoundingClientRect()
    const size = parseFloat(css.fontSize) * k
    const middle = ((rect.top + rect.bottom) / 2 - from.top) * k
    if (parent.closest('.material-symbols-outlined')) {
      const px = Math.round(size)
      parts.push({ image: glyphPicture(raw.trim(), px, css.color, css.fontWeight), size: px, x: (rect.left - from.left) * k, middle })
      continue
    }
    let text = css.textTransform === 'uppercase' ? raw.toUpperCase() : raw
    if (parent.scrollWidth > parent.clientWidth + 1 && parent.clientWidth) {
      text = `${text.slice(0, Math.max(1, Math.floor((text.length * parent.clientWidth) / parent.scrollWidth) - 1))}…`
    }
    parts.push({ text, size, x: (rect.left - from.left) * k, middle, weight: Number(css.fontWeight) || 400, color: toArgb(css.color), spacing: (parseFloat(css.letterSpacing) || 0) / parseFloat(css.fontSize) })
  }
  return parts
}

export function boxOf(el, origin, k, taps, shiftX = 0) {
  const rect = el.getBoundingClientRect()
  const css = getComputedStyle(el)
  const glow = el.querySelector(':scope > .absolute')
  const box = {
    x: Math.round((rect.left - origin.left + shiftX) * k),
    y: Math.round((rect.top - origin.top) * k),
    w: Math.round(rect.width * k),
    h: Math.round(rect.height * k),
    radius: Math.min(parseFloat(css.borderTopLeftRadius) || 0, rect.height / 2) * k,
    fill: toArgb(css.backgroundColor),
    glow: glow ? toArgb(getComputedStyle(glow).backgroundColor) : 0,
    edge: toArgb(css.borderTopColor),
    edgeWidth: (parseFloat(css.borderTopWidth) || 0) * k,
    label: el.getAttribute('aria-label') || el.textContent.trim(),
    parts: textParts(el, rect, k),
  }
  if (el.matches('button')) {
    box.tap = taps.length
    taps.push(el)
  }
  return box
}

export function measureHeader(sheetEl, k) {
  const origin = sheetEl.getBoundingClientRect()
  const taps = []
  const headerEl = sheetEl.querySelector('[data-drawer-header]')
  const lines = [...headerEl.querySelectorAll('[data-drawer-row]')]
  const rows = lines.map(line => {
    const rect = line.getBoundingClientRect()
    return {
      x: Math.round((rect.left - origin.left) * k),
      y: Math.round((rect.top - origin.top) * k),
      w: Math.round(rect.width * k),
      h: Math.round(rect.height * k),
      content: Math.round(line.scrollWidth * k),
      items: [...line.children].map(el => boxOf(el, rect, k, taps, line.scrollLeft)),
    }
  })
  const loose = [...headerEl.querySelectorAll('button')].filter(el => !el.closest('[data-drawer-row]'))
  const fixed = [sheetEl.querySelector('[data-drawer-handle]'), headerEl.querySelector('.drawer-search'), ...loose].filter(Boolean)
    .map(el => (el.matches('.drawer-search') ? { ...boxOf(el, origin, k, taps), label: '' } : boxOf(el, origin, k, taps)))
  const input = headerEl.querySelector('input')
  const data = { fixed, rows }
  if (input) {
    const { x, y, w, h } = boxOf(input, origin, k, [])
    data.search = { x, y: y - Math.round(6 * k), w, h: h + Math.round(12 * k), size: parseFloat(getComputedStyle(input).fontSize) * k, hint: input.placeholder, text: input.value, cleared: !input.value }
  }
  return { data, taps }
}

export function measureIconBox(sheetEl, theme, size) {
  const holder = document.createElement('div')
  holder.className = 'drawer-app-item'
  holder.style.cssText = 'position:absolute;visibility:hidden;left:0;top:0'
  const el = document.createElement('div')
  el.className = `glass-icon-container icon-theme-${theme.toLowerCase()}`
  el.style.cssText = `width:${size}px;height:${size}px;transition:none`
  holder.append(el)
  sheetEl.append(holder)
  const css = getComputedStyle(el)
  const look = { iconFill: toArgb(css.backgroundColor), iconEdge: toArgb(css.borderTopColor) }
  holder.remove()
  return look
}
