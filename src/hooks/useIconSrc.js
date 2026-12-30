import { useCallback } from 'react'
import { useThemeStore } from '../stores/themeStore'
import { accentHex, themedIconSrc } from '../utils/themeAccent'

export default function useIconSrc(theme) {
  const hex = useThemeStore(s => accentHex(s.themeColor, s.dynamicPalette))
  return useCallback((icon) => themedIconSrc(icon, theme, hex), [theme, hex])
}
