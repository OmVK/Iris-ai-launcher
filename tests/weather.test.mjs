import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { fetchCurrentWeather, getWeatherLocationName, lookupCity, saveWeatherLocation } from '../src/utils/weather.js'

const PLACES = {
  paris: [
    { latitude: 48.85, longitude: 2.35, country: 'France', country_code: 'FR', admin1: 'Île-de-France' },
    { latitude: 33.66, longitude: -95.55, country: 'United States', country_code: 'US', admin1: 'Texas' },
  ],
}
let store
let calls

beforeEach(() => {
  store = new Map()
  calls = []
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }
  globalThis.fetch = async (url) => {
    const u = new URL(url)
    calls.push(u)
    const body = u.hostname.startsWith('geocoding')
      ? { results: PLACES[u.searchParams.get('name').toLowerCase()] }
      : { current_weather: { temperature: 10, weathercode: 0 } }
    return { ok: true, json: async () => body }
  }
})

const forecastLat = () => calls.filter((u) => u.hostname === 'api.open-meteo.com').at(-1)?.searchParams.get('latitude')

test('a typed city shows its own weather, looked up once', async () => {
  store.set('iris_weather_lat', '1')
  store.set('iris_weather_lon', '2')
  saveWeatherLocation(' paris ', 'city')
  assert.equal((await fetchCurrentWeather()).city, 'PARIS')
  await fetchCurrentWeather()
  assert.equal(forecastLat(), '48.85')
  assert.equal(calls.filter((u) => u.hostname.startsWith('geocoding')).length, 1)
})

test('a country or state after the comma picks the right city', async () => {
  assert.equal((await lookupCity('Paris, Texas')).lat, 33.66)
  assert.equal((await lookupCity('Paris, France')).lat, 48.85)
})

test('an unknown city never falls back to another city', async () => {
  saveWeatherLocation('Nowhereville', 'city')
  assert.equal(await fetchCurrentWeather(), null)
  assert.equal(getWeatherLocationName(), 'Nowhereville')
})

test('presets need no lookup and ignore letter case', async () => {
  assert.equal((await lookupCity('new york')).lat, 40.7128)
  assert.equal(calls.length, 0)
})

test('detected and older saved locations keep working', async () => {
  store.set('iris_weather_lat', '5')
  store.set('iris_weather_lon', '6')
  store.set('iris_weather_city', 'Neo Tokyo')
  assert.equal(getWeatherLocationName(), 'My location')
  saveWeatherLocation('Lyon', 'gps')
  await fetchCurrentWeather()
  assert.equal(forecastLat(), '5')
  assert.equal(getWeatherLocationName(), 'Lyon')
})
