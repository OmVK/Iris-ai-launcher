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
  const city = localStorage.getItem('iris_weather_city')?.trim()
  return city === 'Neo Tokyo' ? DEFAULT_CITY : city
}

function getSavedCoords() {
  const lat = parseFloat(localStorage.getItem('iris_weather_lat'))
  const lon = parseFloat(localStorage.getItem('iris_weather_lon'))
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null
}

export function isWeatherCityChosen() {
  return localStorage.getItem('iris_weather_source') === 'city'
}

export function saveWeatherLocation(city, source) {
  localStorage.setItem('iris_weather_city', city.trim() || DEFAULT_CITY)
  if (source) localStorage.setItem('iris_weather_source', source)
  else localStorage.removeItem('iris_weather_source')
  if (source === 'city') {
    localStorage.removeItem('iris_weather_lat')
    localStorage.removeItem('iris_weather_lon')
  }
}

function findPreset(city) {
  const key = Object.keys(CITY_COORDS).find((name) => name.toLowerCase() === city.toLowerCase())
  return key ? CITY_COORDS[key] : null
}

function readCachedCity(city) {
  try {
    const cached = JSON.parse(localStorage.getItem('iris_weather_city_coords'))
    return cached?.city === city.toLowerCase() ? { lat: cached.lat, lon: cached.lon } : null
  } catch {
    return null
  }
}

export async function lookupCity(input) {
  const city = input.trim()
  const known = findPreset(city) || readCachedCity(city)
  if (known) return known
  const [name, ...regionParts] = city.split(',').map((part) => part.trim())
  if (!name) return null
  const region = regionParts.join(' ').trim().toLowerCase()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=${region ? 20 : 1}&language=en&format=json`,
      { signal: controller.signal }
    )
    if (!res.ok) throw new Error(`City lookup failed: ${res.status}`)
    const results = (await res.json()).results || []
    const match = region
      ? results.find((r) => [r.country, r.country_code, r.admin1].some((v) => v?.toLowerCase() === region))
      : results[0]
    if (!match) return null
    const coords = { lat: match.latitude, lon: match.longitude }
    localStorage.setItem('iris_weather_city_coords', JSON.stringify({ city: city.toLowerCase(), ...coords }))
    return coords
  } finally {
    clearTimeout(timer)
  }
}

async function getCoords() {
  const saved = isWeatherCityChosen() ? null : getSavedCoords()
  return saved || lookupCity(getSavedCity() || DEFAULT_CITY)
}

export function getWeatherLocationName() {
  const city = getSavedCity()
  if (isWeatherCityChosen() || !getSavedCoords()) return city || DEFAULT_CITY
  if (localStorage.getItem('iris_weather_source') === 'gps') return city || 'My location'
  return city && city !== DEFAULT_CITY ? city : 'My location'
}

export async function fetchCurrentWeather() {
  try {
    const coords = await getCoords()
    if (!coords) return null
    const { lat, lon } = coords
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
    const coords = await getCoords()
    if (!coords) return null
    const { lat, lon } = coords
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
