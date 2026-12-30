const WEATHER_CODE_MAP = {
  0: 'CLEAR', 1: 'CLEAR', 2: 'PARTLY_CLOUDY', 3: 'OVERCAST',
  45: 'FOGGY', 48: 'FOGGY',
  51: 'DRIZZLE', 53: 'DRIZZLE', 55: 'DRIZZLE',
  56: 'FREEZING_DRIZZLE', 57: 'FREEZING_DRIZZLE',
  61: 'RAINY', 63: 'RAINY', 65: 'HEAVY_RAIN',
  66: 'FREEZING_RAIN', 67: 'FREEZING_RAIN',
  71: 'SNOWY', 73: 'SNOWY', 75: 'HEAVY_SNOW',
  77: 'SNOW_GRAINS',
  80: 'SHOWER_RAIN', 81: 'SHOWER_RAIN', 82: 'HEAVY_SHOWER',
  85: 'SNOW_SHOWERS', 86: 'HEAVY_SNOW_SHOWERS',
  95: 'THUNDERSTORM', 96: 'THUNDERSTORM_HAIL', 99: 'THUNDERSTORM_HAIL',
}

function codeToCondition(code) {
  return WEATHER_CODE_MAP[code] || 'UNKNOWN'
}

const DEFAULT_CITY = 'Tokyo'
const CITY_COORDS = {
  'Tokyo': { lat: 35.6764, lon: 139.6500 },
  'New York': { lat: 40.7128, lon: -74.0060 },
  'London': { lat: 51.5072, lon: -0.1276 },
  'Berlin': { lat: 52.5200, lon: 13.4050 },
  'Singapore': { lat: 1.3521, lon: 103.8198 },
  'Sydney': { lat: -33.8688, lon: 151.2093 },
}

function getSavedCity() {
  const city = localStorage.getItem('iris_weather_city')
  return city === 'Neo Tokyo' ? DEFAULT_CITY : city
}

function getSavedCoords() {
  const lat = parseFloat(localStorage.getItem('iris_weather_lat'))
  const lon = parseFloat(localStorage.getItem('iris_weather_lon'))
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null
}

function getCoords() {
  return getSavedCoords() || CITY_COORDS[getSavedCity()] || CITY_COORDS[DEFAULT_CITY]
}

export function getWeatherLocationName() {
  const city = getSavedCity()
  if (getSavedCoords()) return city && city !== DEFAULT_CITY ? city : 'My location'
  return city in CITY_COORDS ? city : DEFAULT_CITY
}

export async function fetchCurrentWeather() {
  try {
    const { lat, lon } = getCoords()
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`
    )
    const data = await res.json()
    if (!data?.current_weather) return null
    const temp = Math.round(data.current_weather.temperature)
    const condition = codeToCondition(data.current_weather.weathercode)
    const city = getWeatherLocationName().toUpperCase().replace(/\s+/g, '_')
    return { temp, condition, city, displayString: `${city} // ${temp}°C // ${condition}` }
  } catch (e) {
    return null
  }
}

export async function fetchDetailedWeather() {
  try {
    const { lat, lon } = getCoords()
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,uv_index,weather_code&daily=temperature_2m_max,weather_code&timezone=auto`
    )
    const data = await res.json()
    if (!data?.current) return null
    const temp = Math.round(data.current.temperature_2m)
    const condition = codeToCondition(data.current.weather_code)
    const forecast = []
    if (data.daily?.time) {
      for (let i = 1; i <= 3; i++) {
        forecast.push({
          day: new Date(data.daily.time[i]).toLocaleDateString([], { weekday: 'short' }).toUpperCase(),
          temp: Math.round(data.daily.temperature_2m_max[i]),
          cond: codeToCondition(data.daily.weather_code[i]),
        })
      }
    }
    return {
      temp, condition,
      humidity: data.current.relative_humidity_2m ?? null,
      wind: Math.round(data.current.wind_speed_10m),
      uv: data.current.uv_index == null ? null : Math.round(data.current.uv_index),
      forecast,
    }
  } catch (e) {
    return null
  }
}
