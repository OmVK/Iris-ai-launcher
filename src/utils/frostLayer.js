const LOOK = { position: 'absolute', margin: '0', transform: 'none', pointerEvents: 'none' }

function opaque(style) {
  return style.backgroundImage !== 'none' || !/^(transparent|rgba\(.*,\s*0\))$/.test(style.backgroundColor)
}

export function clearFrost(scrim) {
  if (!scrim) return
  delete scrim.dataset.frosted
  scrim.querySelector('[data-frost]')?.replaceChildren()
}

export function buildFrost(scrim) {
  clearFrost(scrim)
  const host = scrim?.querySelector('[data-frost]')
  const wallpaper = document.querySelector('[data-wallpaper]')
  const home = document.querySelector('[data-page="home"]')
  if (!host || !wallpaper || !home || wallpaper.dataset.wallpaper === 'live' || home.dataset.showing !== 'true') return false
  if (getComputedStyle(scrim).backdropFilter === 'none' || !opaque(getComputedStyle(wallpaper))) return false

  const frame = scrim.getBoundingClientRect()
  const zoom = frame.width / (scrim.offsetWidth || frame.width) || 1
  const spots = [...home.querySelectorAll('.glass-icon-container')]
    .map(el => ({ el, rect: el.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width && rect.right > frame.left && rect.left < frame.right && rect.bottom > frame.top && rect.top < frame.bottom)

  const soft = document.createElement('div')
  soft.className = 'frost-soft'
  soft.append(wallpaper.cloneNode(false))
  spots.forEach(({ el, rect }) => {
    const copy = el.cloneNode(true)
    Object.assign(copy.style, LOOK, {
      left: `${(rect.left - frame.left) / zoom}px`,
      top: `${(rect.top - frame.top) / zoom}px`,
      width: `${rect.width / zoom}px`,
      height: `${rect.height / zoom}px`,
    })
    soft.append(copy)
  })
  soft.querySelectorAll('img').forEach((img) => { img.loading = 'eager' })
  soft.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'))
  const edge = document.createElement('div')
  edge.className = 'frost-soft frost-edge'
  edge.append(wallpaper.cloneNode(false))
  host.replaceChildren(edge, soft)
  host.querySelectorAll('[data-wallpaper]').forEach(el => el.removeAttribute('data-wallpaper'))
  scrim.dataset.frosted = 'true'
  return true
}
