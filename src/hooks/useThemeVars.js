import { useEffect } from 'react'
import { accentColors } from '../utils/themeAccent'

export default function useThemeVars({ themeColor, dynamicPalette, glassOpacity, darkGlassTheme, textSize }) {
  useEffect(() => {
    const [rgb, hex, hexSec] = accentColors(themeColor, dynamicPalette)
    document.documentElement.style.setProperty('--primary-rgb', rgb)
    document.documentElement.style.setProperty('--primary-rgb-space', rgb.replace(/,\s*/g, ' '))
    document.documentElement.style.setProperty('--primary-color', hex)
    document.documentElement.style.setProperty('--primary-color-secondary', hexSec)
  }, [themeColor, dynamicPalette])

  useEffect(() => {
    document.documentElement.style.setProperty('--glass-opacity', glassOpacity / 100)
  }, [glassOpacity])

  useEffect(() => {
    document.documentElement.style.setProperty('--text-scale', (textSize || 100) / 100)
  }, [textSize])

  useEffect(() => {
    if (darkGlassTheme !== undefined) {
      document.body.classList.toggle('dark-glass-theme', !!darkGlassTheme)
    }
  }, [darkGlassTheme])

  useEffect(() => {
    document.body.style.backgroundColor = '#020617'
    document.documentElement.style.backgroundColor = '#020617'
    document.getElementById('root').style.background = 'transparent'
  }, [])
}
