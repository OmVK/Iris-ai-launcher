import { useHomeLayoutStore } from '../stores/homeLayoutStore'
import { deleteUnusedAppWidgets, requestAppWidget } from './appWidgets'

const FULL_WIDTH = 9999

const store = () => useHomeLayoutStore.getState()

export async function addHomeWidget(info, place, sizeOf) {
  const added = await requestAppWidget(info.provider)
  const widget = {
    id: `widget_${added.id}`,
    widgetId: added.id,
    provider: added.provider,
    label: added.label,
    appLabel: added.appLabel,
    place,
    size: sizeOf(added),
  }
  store().setWidgets(widgets => [...widgets.filter(w => w.id !== widget.id), widget])
  store().setFocusId(widget.id)
  return widget
}

export async function restoreHomeWidget(widget) {
  const added = await requestAppWidget(widget.provider)
  store().setWidgets(widgets => widgets.map(w => w.id === widget.id ? { ...w, widgetId: added.id } : w))
}

export function moveWidgetTo(widget, place, isFullWidth) {
  store().setWidgets(widgets => widgets.map(w => {
    if (w.id !== widget.id) return w
    const { box, ...rest } = w
    return { ...rest, place, size: box ? { w: isFullWidth ? FULL_WIDTH : box.w, h: box.h } : w.size }
  }))
  store().setFocusId(widget.id)
}

export function removeHomeWidget(widget) {
  store().setWidgets(widgets => widgets.filter(w => w.id !== widget.id))
  deleteUnusedAppWidgets()
}

export function clearHomeLayout() {
  store().clearHome()
  deleteUnusedAppWidgets()
}
