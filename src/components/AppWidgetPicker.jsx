import { useEffect, useMemo, useState } from 'react'
import { appWidgetPreview, listAppWidgets } from '../utils/appWidgets'
import { addHomeWidget } from '../utils/homeWidgets'
import { rowsThatFit, widgetSpan } from '../utils/homeLayout'
import { useThemeStore } from '../stores/themeStore'
import { homeRowHeight } from './HomeGrid'
import { isNative } from './LauncherPlugin'
import Overlay from './Overlay'

const HOME_SIDE_MARGIN = 32
const HOME_RESERVED_HEIGHT = 160

export default function AppWidgetPicker({ onClose, onAdded }) {
  const [widgets, setWidgets] = useState(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { gridColumns, gridRows, homeIconSize, homeTextSize, showAppLabels, dpiScale } = useThemeStore()

  const scale = (dpiScale || 100) / 100
  const rowHeight = homeRowHeight(homeIconSize, homeTextSize, showAppLabels)
  const grid = {
    width: window.innerWidth / scale - HOME_SIDE_MARGIN,
    columns: gridColumns,
    rows: rowsThatFit(window.innerHeight / scale - HOME_RESERVED_HEIGHT, rowHeight, gridRows),
    rowHeight,
  }

  useEffect(() => {
    let mounted = true
    listAppWidgets()
      .then(list => { if (mounted) setWidgets(list) })
      .catch(e => { if (mounted) { setWidgets([]); setError(e?.message || 'The widget list could not be loaded.') } })
    return () => { mounted = false }
  }, [])

  const groups = useMemo(() => {
    const wanted = query.trim().toLowerCase()
    const byApp = new Map()
    for (const w of widgets || []) {
      if (wanted && !`${w.appLabel} ${w.label}`.toLowerCase().includes(wanted)) continue
      byApp.set(w.packageId, [...(byApp.get(w.packageId) || []), w])
    }
    return [...byApp.values()].sort((a, b) => a[0].appLabel.localeCompare(b[0].appLabel))
  }, [widgets, query])

  const choose = async (info) => {
    setBusy(true)
    setError('')
    try {
      onAdded(await addHomeWidget(info, grid))
    } catch (e) {
      setBusy(false)
      if (e?.code !== 'CANCELLED') setError(e?.message || 'This widget could not be added.')
    }
  }

  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-label="Widgets from other apps" className="absolute inset-x-4 top-[8vh] bottom-[8vh] max-w-md mx-auto flex flex-col gap-3 p-4 rounded-2xl bg-[#020617]/95 border border-primary-fixed-dim/40 font-mono-data">
        <div className="flex items-center gap-2">
          <p className="flex-1 text-xs font-bold uppercase tracking-wider text-primary-fixed-dim">Widgets from other apps</p>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 text-on-surface-variant">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>
        <input aria-label="Search widgets" placeholder="Search widgets" value={query} onChange={e => setQuery(e.target.value)} className="w-full bg-black/40 border border-primary-fixed-dim/30 rounded-lg px-3 py-2 text-white text-sm outline-none focus:border-primary-fixed-dim" />
        {error && <p role="alert" className="text-[11px] text-error">{error}</p>}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-4">
          {widgets === null && <p className="text-[11px] text-on-surface-variant">Loading widgets</p>}
          {widgets !== null && groups.length === 0 && !error && (
            <p className="text-[11px] text-on-surface-variant">{isNative ? 'No widgets found.' : 'Widgets from other apps only work on an Android phone.'}</p>
          )}
          {groups.map(group => (
            <section key={group[0].packageId} className="space-y-2">
              <h3 className="text-[11px] font-bold text-white">{group[0].appLabel}</h3>
              <div className="grid grid-cols-2 gap-2">
                {group.map(info => {
                  const span = widgetSpan(info, grid)
                  return (
                    <button key={info.provider} type="button" disabled={busy} onClick={() => choose(info)} className="p-2 flex flex-col items-center gap-1.5 rounded-xl bg-white/5 border border-white/10 text-[10.5px] text-on-surface-variant active:scale-95 transition-transform disabled:opacity-50">
                      <img src={appWidgetPreview(info.provider)} alt="" loading="lazy" className="w-full h-20 object-contain" />
                      <span className="w-full truncate text-center text-white">{info.label}</span>
                      <span>{span.w} × {span.h}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </Overlay>
  )
}
