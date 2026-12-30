import { registerPlugin } from '@capacitor/core'
import { create } from 'zustand'
import { isNative } from '../components/LauncherPlugin'
import { useHomeLayoutStore } from '../stores/homeLayoutStore'
import PowerSaveManager from './PowerSaveManager'

const plugin = registerPlugin('IrisWidgets')
const SYNC_DELAY_MS = 80
const sizes = new Map()
let syncTimer = null
let started = false

export const useAppWidgetStore = create(() => ({ pictures: {}, missing: [] }))

const setPicture = ({ id, version, scrollable }) => {
  if (!version) return
  useAppWidgetStore.setState(s => ({ pictures: { ...s.pictures, [id]: { version, scrollable } } }))
}

const updateInterval = () => PowerSaveManager.shouldDisable('liveWidgetUpdates') ? 3000 : PowerSaveManager.shouldDisable('backdropBlur') ? 1000 : 500

async function start() {
  if (started) return
  started = true
  await plugin.addListener('widgetPicture', setPicture)
  await plugin.keepOnly({ ids: useHomeLayoutStore.getState().widgets.map(w => w.widgetId) })
}

async function sync() {
  syncTimer = null
  if (!isNative) return
  try {
    await start()
    const widgets = [...sizes].map(([id, size]) => ({ id, ...size }))
    const result = await plugin.show({ widgets })
    result.widgets.forEach(setPicture)
    useAppWidgetStore.setState({ missing: result.missing })
  } catch (e) {
    console.warn('Widgets could not be shown', e)
  }
}

function scheduleSync() {
  if (!syncTimer) syncTimer = setTimeout(sync, SYNC_DELAY_MS)
}

export function showAppWidget(widgetId, width, height) {
  const old = sizes.get(widgetId)
  if (old?.width === width && old?.height === height) return
  sizes.set(widgetId, { width, height })
  scheduleSync()
}

export function hideAppWidget(widgetId) {
  if (sizes.delete(widgetId)) scheduleSync()
}

export function setAppWidgetsActive(active) {
  if (!isNative) return
  plugin.setActive({ active, interval: updateInterval() }).catch(() => {})
  if (active && sizes.size) scheduleSync()
}

export function touchAppWidget(widgetId, action, x, y) {
  if (isNative) plugin.touch({ id: widgetId, action, x, y }).catch(() => {})
}

export const appWidgetPicture = (widgetId, version) => `https://localhost/__iris_widget__/${widgetId}?v=${version}`

export const appWidgetPreview = (provider) => `https://localhost/__iris_widget_preview__?provider=${encodeURIComponent(provider)}`

export async function listAppWidgets() {
  return isNative ? (await plugin.list()).widgets : []
}

export function requestAppWidget(provider) {
  return plugin.add({ provider })
}

export async function clearAppWidgets() {
  if (isNative) await plugin.keepOnly({ ids: [] }).catch(() => {})
}

export function deleteAppWidget(widgetId) {
  sizes.delete(widgetId)
  const ids = useHomeLayoutStore.getState().widgets.map(w => w.widgetId).filter(id => id !== widgetId)
  if (isNative) plugin.keepOnly({ ids }).catch(() => {})
}
