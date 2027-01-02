import { cornerOf, toArgb } from './nativeDrawerMath'

export function measureList(sampleEl, rootRect, k) {
  const frame = sampleEl.getBoundingClientRect()
  const frameCss = getComputedStyle(sampleEl)
  const [first, second] = Array.from(sampleEl.children).map(el => el.getBoundingClientRect())
  const scroll = sampleEl.parentElement
  const part = (name) => sampleEl.querySelector(`[data-row-${name}]`)
  const words = (name) => {
    const css = getComputedStyle(part(name))
    const size = parseFloat(css.fontSize)
    return {
      [`${name}Size`]: size * k,
      [`${name}Weight`]: Number(css.fontWeight) || 400,
      [`${name}Spacing`]: (parseFloat(css.letterSpacing) || 0) / size,
      [`${name}Color`]: toArgb(css.color),
    }
  }
  const icon = sampleEl.querySelector('.glass-icon-container')
  const box = Object.fromEntries(['name', 'package', 'size', 'tag'].map(name => [name, part(name).getBoundingClientRect()]))
  const iconBox = icon.getBoundingClientRect()
  const image = icon.querySelector('img').getBoundingClientRect()
  const tagCss = getComputedStyle(part('tag'))
  return {
    padLeft: Math.round((first.left - rootRect.left) * k),
    padRight: Math.round((rootRect.right - first.right) * k),
    padTop: Math.round((first.top - scroll.getBoundingClientRect().top + scroll.scrollTop) * k),
    padBottom: Math.round((parseFloat(getComputedStyle(scroll).paddingBottom) + frame.bottom - second.bottom) * k),
    rowGap: Math.round((second.top - first.bottom) * k),
    frame: {
      inset: (first.left - frame.left) * k,
      radius: parseFloat(frameCss.borderTopLeftRadius) * k,
      width: (parseFloat(frameCss.borderTopWidth) || 0) * k,
      color: toArgb(frameCss.borderTopColor),
    },
    row: {
      ...words('name'), ...words('package'), ...words('size'), ...words('tag'),
      pad: (iconBox.left - first.left) * k, gap: (box.name.left - iconBox.right) * k,
      icon: iconBox.width * k, iconRadius: cornerOf(getComputedStyle(icon).borderTopLeftRadius, iconBox.width) * k, picture: image.width * k,
      nameLine: box.name.height * k, packageLine: box.package.height * k, packageGap: (box.package.top - box.name.bottom) * k,
      tagGap: (box.tag.left - box.size.right) * k, tagHeight: box.tag.height * k,
      tagPad: (parseFloat(tagCss.paddingLeft) + parseFloat(tagCss.borderLeftWidth)) * k,
      tagRadius: parseFloat(tagCss.borderTopLeftRadius) * k, tagFill: toArgb(tagCss.backgroundColor), tagEdge: toArgb(tagCss.borderTopColor),
      stroke: (parseFloat(tagCss.borderTopWidth) || 1) * k,
    },
  }
}
