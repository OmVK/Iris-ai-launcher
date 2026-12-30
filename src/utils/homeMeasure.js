export function homeScale(root) {
  return root?.offsetWidth ? window.innerWidth / root.offsetWidth : 1
}

export function viewRect(root, el) {
  const rootWidth = root.getBoundingClientRect().width
  const k = rootWidth ? window.innerWidth / rootWidth : 1
  const rect = el.getBoundingClientRect()
  return {
    left: rect.left * k,
    top: rect.top * k,
    right: rect.right * k,
    bottom: rect.bottom * k,
    width: rect.width * k,
    height: rect.height * k,
  }
}
