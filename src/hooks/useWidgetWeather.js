import { useState, useEffect, useCallback, useRef } from 'react'
import { Geolocation } from '@capacitor/geolocation'
import { fetchDetailedWeather, getWeatherLocationName, isWeatherCityChosen } from '../utils/weather'
import PowerSaveManager from '../utils/PowerSaveManager'
import { formatClock } from '../utils/clockFormat'
import { useThemeStore } from '../stores/themeStore'

export default function useWidgetWeather({ isAppActive, activePage, powerSaveMode }) {
  const [weatherCity, setWeatherCity] = useState(getWeatherLocationName)
  const [weatherData, setWeatherData] = useState(null)
  const [isWeatherStale, setIsWeatherStale] = useState(false)
  const [isWeatherLoading, setIsWeatherLoading] = useState(false)
  const use24HourClock = useThemeStore(s => s.use24HourClock)
  const [weatherLocalTime, setWeatherLocalTime] = useState('')

  useEffect(() => {
    let timeoutId
    let intervalId
    if (isAppActive && activePage === 'widgets') {
      const updateClock = () =>
        setWeatherLocalTime(formatClock(new Date(), { use24: use24HourClock }))
      updateClock()
      const msUntilNextMinute = 60000 - (Date.now() % 60000)
      timeoutId = setTimeout(() => {
        updateClock()
        intervalId = setInterval(updateClock, 60000)
      }, msUntilNextMinute)
    }
    return () => {
      if (timeoutId) clearTimeout(timeoutId)
      if (intervalId) clearInterval(intervalId)
    }
  }, [isAppActive, activePage, powerSaveMode, use24HourClock])

  const hasWeather = useRef(false)

  const fetchWeather = useCallback(async (quiet) => {
    if (quiet !== true || !hasWeather.current) setIsWeatherLoading(true)
    if (!isWeatherCityChosen()) {
      try {
        const pos = await Geolocation.getCurrentPosition({ timeout: 6000, enableHighAccuracy: false })
        if (pos?.coords) {
          localStorage.setItem('iris_weather_lat', pos.coords.latitude)
          localStorage.setItem('iris_weather_lon', pos.coords.longitude)
        }
      } catch {}
    }

    try {
      const data = await fetchDetailedWeather()
      if (data) {
        hasWeather.current = true
        setWeatherData(data)
      }
      setIsWeatherStale(!data)
    } catch {
      setIsWeatherStale(true)
    }
    setWeatherCity(getWeatherLocationName())
    setIsWeatherLoading(false)
  }, [])

  useEffect(() => {
    let timer
    if (isAppActive && activePage === 'widgets') {
      fetchWeather(true)
      const pollMs = PowerSaveManager.getPollingInterval('weatherPollMs') || 60000
      timer = setInterval(() => fetchWeather(true), pollMs)
    }
    return () => {
      if (timer) clearInterval(timer)
    }
  }, [isAppActive, activePage, powerSaveMode, fetchWeather])

  return {
    weatherCity,
    weatherData,
    isWeatherLoading,
    isWeatherStale,
    weatherLocalTime,
    refreshWeather: fetchWeather,
  }
}
