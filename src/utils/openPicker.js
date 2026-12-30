let closeCurrent = null

export function registerOpenPicker(close) {
  closeCurrent = close
  return () => {
    if (closeCurrent === close) closeCurrent = null
  }
}

export function closeOpenPicker() {
  if (!closeCurrent) return false
  const close = closeCurrent
  closeCurrent = null
  close()
  return true
}
