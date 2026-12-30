import { useCallback, useEffect, useState } from 'react'
import HapticFeedback, { HAPTICS_CHANGED_EVENT } from '../utils/HapticFeedback'

export default function useHapticsSetting() {
  const [enabled, setEnabled] = useState(HapticFeedback.isEnabled)

  useEffect(() => {
    const sync = () => setEnabled(HapticFeedback.isEnabled())
    window.addEventListener(HAPTICS_CHANGED_EVENT, sync)
    return () => window.removeEventListener(HAPTICS_CHANGED_EVENT, sync)
  }, [])

  return [enabled, useCallback((value) => HapticFeedback.setEnabled(value), [])]
}
