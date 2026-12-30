import { useHomeLayoutStore } from '../stores/homeLayoutStore'
import { clearAppWidgets, deleteAppWidget, requestAppWidget } from './appWidgets'
import { widgetSpan } from './homeLayout'

export async function addHomeWidget(info, grid) {
  const added = await requestAppWidget(info.provider)
  const widget = {
    id: `widget_${added.id}`,
    widgetId: added.id,
    provider: added.provider,
    label: added.label,
    appLabel: added.appLabel,
    ...widgetSpan(added, grid),
  }
  useHomeLayoutStore.getState().setWidgets(widgets => [...widgets.filter(w => w.id !== widget.id), widget])
  return widget
}

export async function restoreHomeWidget(widget) {
  const added = await requestAppWidget(widget.provider)
  useHomeLayoutStore.getState().setWidgets(widgets => widgets.map(w => w.id === widget.id ? { ...w, widgetId: added.id } : w))
}

export function removeHomeWidget(widget) {
  useHomeLayoutStore.getState().setWidgets(widgets => widgets.filter(w => w.id !== widget.id))
  deleteAppWidget(widget.widgetId)
}

export function clearHomeLayout() {
  useHomeLayoutStore.getState().reset()
  clearAppWidgets()
}
