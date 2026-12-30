import { create } from 'zustand'

const LAYOUT_KEY = 'home_layout'
const WIDGETS_KEY = 'home_widgets'

function load(key, isValid) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key))
    return isValid(parsed) ? parsed : null
  } catch { return null }
}

function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

const isLayout = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const isWidgetList = (v) => Array.isArray(v) && v.every(w => w && typeof w.id === 'string')

export const isPageWidget = (widget) => widget.place === 'page'

export const useHomeLayoutStore = create((set, get) => ({
  layout: load(LAYOUT_KEY, isLayout),
  widgets: load(WIDGETS_KEY, isWidgetList) || [],
  focusId: null,

  setLayout: (layout) => { save(LAYOUT_KEY, layout); set({ layout }) },
  setWidgets: (updater) => {
    const widgets = typeof updater === 'function' ? updater(get().widgets) : updater
    save(WIDGETS_KEY, widgets.length ? widgets : null)
    set({ widgets })
  },
  setFocusId: (focusId) => set({ focusId }),
  clearHome: () => {
    get().setLayout(null)
    get().setWidgets(widgets => widgets.filter(isPageWidget))
  },
}))
