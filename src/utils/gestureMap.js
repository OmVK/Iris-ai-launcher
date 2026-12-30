const GESTURE_MAP_KEY = 'iris_gesture_map'
export const GESTURE_MAP_EVENT = 'iris-gesture-map-changed'
export const ASSISTANT_GESTURE_SLOTS = ['double_tap', 'long_press_empty', 'two_finger_swipe_up']

const DEFAULT_GESTURE_MAP = {
  swipe_up: { action: 'open_drawer' },
  swipe_down: { action: 'notifications' },
  double_tap: { action: 'open_search' },
  swipe_left: { action: 'do_nothing' },
  swipe_right: { action: 'do_nothing' },
  long_press_empty: { action: 'do_nothing' },
  pinch_in: { action: 'do_nothing' },
  two_finger_swipe_up: { action: 'do_nothing' },
  two_finger_swipe_down: { action: 'do_nothing' },
}

export function loadGestureMap() {
  try {
    const raw = localStorage.getItem(GESTURE_MAP_KEY)
    if (raw) return { ...DEFAULT_GESTURE_MAP, ...JSON.parse(raw) }
  } catch {}
  return { ...DEFAULT_GESTURE_MAP }
}

export function saveGestureMap(map) {
  try { localStorage.setItem(GESTURE_MAP_KEY, JSON.stringify(map)) } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(GESTURE_MAP_EVENT))
}

export function getAssistantGestureSlot() {
  const map = loadGestureMap()
  return ASSISTANT_GESTURE_SLOTS.find(slot => map[slot]?.action === 'assistant') || null
}

export function setAssistantGestureSlot(slotId) {
  const map = loadGestureMap()
  for (const slot of ASSISTANT_GESTURE_SLOTS) {
    if (map[slot]?.action === 'assistant') {
      map[slot] = { action: slot === 'double_tap' ? 'open_search' : 'do_nothing' }
    }
  }
  if (slotId) map[slotId] = { action: 'assistant' }
  saveGestureMap(map)
}
