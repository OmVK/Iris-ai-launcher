export function tapThrough(cover) {
  const pass = (event) => {
    const el = typeof cover === 'function' ? cover(event.target) : cover
    if (!el?.contains(event.target)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    document.elementsFromPoint(event.clientX, event.clientY).find(below => !el.contains(below))?.click()
  }
  document.addEventListener('click', pass, true)
  return () => document.removeEventListener('click', pass, true)
}
