const openPickers = []

export function registerOpenPicker(close) {
  openPickers.push(close)
  return () => {
    const index = openPickers.lastIndexOf(close)
    if (index !== -1) openPickers.splice(index, 1)
  }
}

export function closeOpenPicker() {
  const close = openPickers.pop()
  if (!close) return false
  close()
  return true
}

export function closeAllPickers() {
  while (openPickers.length > 0) closeOpenPicker()
}
