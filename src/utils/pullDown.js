const FLICK = 350

export function pullProgress(from, dy, height, stretch = () => 0) {
  const y = from * height + dy
  if (y <= 0) return 0
  return y <= height ? y / height : 1 + stretch(y - height) / height
}

export function pullTarget(wasOpen, progress, velocity) {
  if (Math.abs(velocity) > FLICK) return velocity > 0
  return wasOpen ? progress > 0.75 : progress > 0.25
}
