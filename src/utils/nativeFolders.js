import { boxOf, textParts } from './nativeDrawer'
import { blurOf, cornerOf, toArgb } from './nativeDrawerMath'
import { motionOn, motionPace } from './motionOrigin'

export function measureCard(el, k) {
  const from = el.getBoundingClientRect()
  const marks = []
  const visit = (node) => {
    if (node.matches('.material-symbols-outlined')) return
    const rect = node.getBoundingClientRect()
    const css = getComputedStyle(node)
    const at = {
      x: Math.round((rect.left - from.left) * k),
      y: Math.round((rect.top - from.top) * k),
      w: Math.round(rect.width * k),
      h: Math.round(rect.height * k),
      radius: cornerOf(css.borderTopLeftRadius, rect.width) * k,
    }
    if (node.tagName === 'IMG') {
      marks.push({ ...at, image: node.getAttribute('src') })
      return
    }
    const edgeWidth = (parseFloat(css.borderTopWidth) || 0) * k
    const fill = toArgb(css.backgroundColor)
    const edge = edgeWidth ? toArgb(css.borderTopColor) : 0
    if (fill >>> 24 || edge >>> 24) marks.push({ ...at, fill, edge, edgeWidth, dashed: css.borderTopStyle === 'dashed' })
    Array.from(node.children).forEach(visit)
  }
  visit(el)
  for (const part of textParts(el, from, k)) {
    if (part.image) marks.push({ image: part.image, x: Math.round(part.x), y: Math.round(part.middle - part.size / 2), w: part.size, h: part.size })
    else marks.push({ text: part.text, x: part.x, y: part.middle, size: part.size, weight: part.weight, color: part.color, spacing: part.spacing })
  }
  const source = (el.querySelector('.glass-icon-container') || el).getBoundingClientRect()
  return {
    h: Math.round(from.height * k),
    marks,
    origin: [(source.left - from.left) * k, (source.top - from.top) * k, (source.right - from.left) * k, (source.bottom - from.top) * k].map(Math.round),
  }
}

export function measureCardGrid(gridEl, rootRect, k) {
  const first = gridEl.firstElementChild.getBoundingClientRect()
  const rect = gridEl.getBoundingClientRect()
  const scroll = gridEl.parentElement.getBoundingClientRect()
  const css = getComputedStyle(gridEl)
  const px = (value) => Math.round((parseFloat(value) || 0) * k)
  return {
    padLeft: Math.round((first.left - rootRect.left) * k),
    padRight: Math.round((rootRect.right - rect.right) * k) + px(css.paddingRight),
    padTop: Math.round((first.top - scroll.top + gridEl.parentElement.scrollTop) * k),
    padBottom: px(css.paddingBottom) + px(getComputedStyle(gridEl.parentElement).paddingBottom),
    rowGap: px(css.columnGap),
  }
}

export function measureFolderWindow(sampleEl, k) {
  const sheet = sampleEl.firstElementChild
  const box = sheet.getBoundingClientRect()
  const css = getComputedStyle(sheet)
  const title = sheet.querySelector('h2')
  const titleCss = getComputedStyle(title)
  const titleRect = title.getBoundingClientRect()
  const [edit, close] = Array.from(sheet.querySelectorAll('button')).map(el => boxOf(el, box, k, []))
  const icons = Array.from(sheet.querySelectorAll('[data-tile-icon]'))
  const tiles = icons.map(el => el.parentElement.getBoundingClientRect())
  const icon = icons[0].getBoundingClientRect()
  const iconCss = getComputedStyle(icons[0])
  const image = icons[0].querySelector('img')
  const label = sheet.querySelector('[data-tile-label]')
  const labelRect = label.getBoundingClientRect()
  const labelCss = getComputedStyle(label)
  const list = icons[0].parentElement.parentElement
  const emptyCss = getComputedStyle(sheet.querySelector('[data-folder-empty]'))
  const spaced = (style) => (parseFloat(style.letterSpacing) || 0) / parseFloat(style.fontSize)
  const pad = tiles[0].left - box.left
  return {
    animated: motionOn(), pace: motionPace(),
    unit: (parseFloat(css.borderTopWidth) || 1) * k,
    width: Math.round(box.width * k), pad: pad * k, head: (tiles[0].top - box.top) * k,
    listEnd: Math.round((box.width - pad * 2 - (tiles[3].right - tiles[0].left)) * k),
    least: (parseFloat(getComputedStyle(list).minHeight) || 0) * k,
    gapX: Math.round((tiles[1].left - tiles[0].right) * k), gapY: Math.round((tiles[4].top - tiles[0].bottom) * k),
    radius: parseFloat(css.borderTopLeftRadius) * k, fill: toArgb(css.backgroundColor), edge: toArgb(css.borderTopColor),
    blur: blurOf(css.backdropFilter || css.webkitBackdropFilter) * k,
    titleSize: parseFloat(titleCss.fontSize) * k, titleWeight: Number(titleCss.fontWeight) || 700, titleSpacing: spaced(titleCss),
    titleMiddle: ((titleRect.top + titleRect.bottom) / 2 - box.top) * k,
    edit, close,
    icon: icon.width * k, iconRadius: cornerOf(iconCss.borderTopLeftRadius, icon.width) * k,
    iconFill: toArgb(iconCss.backgroundColor), iconEdge: toArgb(iconCss.borderTopColor),
    picture: image.getBoundingClientRect().width * k, corner: cornerOf(getComputedStyle(image).borderTopLeftRadius, image.getBoundingClientRect().width) * k,
    labelGap: (labelRect.top - icon.bottom) * k, labelLine: labelRect.height * k, labelSize: parseFloat(labelCss.fontSize) * k,
    labelWeight: Number(labelCss.fontWeight) || 500, labelSpacing: spaced(labelCss), labelColor: toArgb(labelCss.color),
    emptySize: parseFloat(emptyCss.fontSize) * k, emptyColor: toArgb(emptyCss.color),
  }
}
