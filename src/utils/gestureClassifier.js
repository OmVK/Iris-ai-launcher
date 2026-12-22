export function classifyHomeGesture({
  deltaX = 0,
  deltaY = 0,
  startY = null,
  viewportHeight = 800,
  duration = 0,
  maxTouchCount = 1,
  pinchRatio = 0
}) {
  if (maxTouchCount >= 2) {
    if (pinchRatio > 0 && pinchRatio < 0.78) return 'pinch_in'
    if (Math.abs(deltaY) > 55) return deltaY < 0 ? 'two_finger_swipe_up' : 'two_finger_swipe_down'
    return null
  }

  const absDeltaX = Math.abs(deltaX)
  const absDeltaY = Math.abs(deltaY)
  const isFlick = duration > 0 && duration < 320
  const dynamicMinSwipe = isFlick ? 40 : 55

  if (absDeltaX < 10 && absDeltaY < 10) {
    if (duration > 500) return 'long_press_empty'
    return null
  }

  if (absDeltaX < dynamicMinSwipe && absDeltaY < dynamicMinSwipe) return null

  if (deltaY < 0 && startY !== null && startY !== undefined && startY > viewportHeight - 64) {
    return null
  }

  if (absDeltaX > absDeltaY) {
    return deltaX > 0 ? 'swipe_right' : 'swipe_left'
  }
  return deltaY > 0 ? 'swipe_down' : 'swipe_up'
}
