import { useState } from 'react'
import ThemedSelect from '../../components/ThemedSelect'
import AppWidgetPicker from '../../components/AppWidgetPicker'
import { useAppStore } from '../../stores/appStore'

const DEFAULT_WIDGETS = [
  { id: 'performance', label: 'Performance', icon: 'memory' },
  { id: 'screentime', label: 'Screen Time', icon: 'timelapse' },
  { id: 'weather', label: 'Weather', icon: 'cloud' },
  { id: 'stocks', label: 'Stocks & Crypto', icon: 'show_chart' },
  { id: 'media', label: 'Media Player', icon: 'graphic_eq' },
  { id: 'tasks', label: 'Tasks', icon: 'checklist' },
  { id: 'clock', label: 'Digital Clock', icon: 'schedule' },
  { id: 'analog_clock', label: 'Analog Clock', icon: 'watch' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar_month' },
  { id: 'battery', label: 'Battery', icon: 'battery_charging_full' },
  { id: 'notes', label: 'Quick Notes', icon: 'edit_note' },
  { id: 'ping', label: 'Network Ping', icon: 'network_ping' },
  { id: 'signal', label: 'Signal', icon: 'signal_cellular_alt' }
]

export default function WidgetConfig({
  activeWidgetIds,
  customWidgets,
  onAddWidget,
  onRemoveWidget,
  onCreateCustomWidget,
  onAddSpacer,
  isEditMode,
  setIsEditMode,
  onResetLayout
}) {
  const [isConfigOpen, setIsConfigOpen] = useState(false)
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const setActivePage = useAppStore(s => s.setActivePage)
  const [customTitle, setCustomTitle] = useState('')
  const [customIcon, setCustomIcon] = useState('widgets')
  const [customContent, setCustomContent] = useState('')

  const allAvailableWidgets = [
    ...DEFAULT_WIDGETS,
    ...customWidgets.map(w => ({ id: w.id, label: `Custom: ${w.label}`, icon: w.icon || 'widgets' }))
  ]

  const handleCreate = (e) => {
    e.preventDefault()
    if (!customTitle.trim()) return
    onCreateCustomWidget({
      id: 'custom_' + Date.now(),
      label: customTitle.trim(),
      icon: customIcon || 'widgets',
      content: customContent.trim() || 'No text added'
    })
    setCustomTitle('')
    setCustomContent('')
  }

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Top Action Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 w-full max-w-4xl">
        {/* Customize / Workshop Toggle */}
        <button
          onClick={() => setIsConfigOpen(!isConfigOpen)}
          className="min-h-[40px] iris-card flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-white/10 shrink-0 transition-colors cursor-pointer active:scale-95 text-primary-fixed-dim shadow-[0_2px_12px_rgba(0,0,0,0.35)]"
        >
          <span className="material-symbols-outlined text-xs">space_dashboard</span>
          <span className="font-label-caps text-[10px] tracking-normal text-left font-semibold">
            {isConfigOpen ? 'CLOSE' : 'ADD WIDGETS'}
          </span>
          <span className="material-symbols-outlined text-xs text-white/40 transition-transform duration-300" style={{ transform: isConfigOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
            expand_more
          </span>
        </button>

        {/* Quick Edit Mode & Spacer Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onAddSpacer}
            className="min-h-[40px] flex items-center gap-1 px-2 py-1.5 whitespace-nowrap rounded-full border border-cyan-500/30 bg-cyan-950/40 hover:bg-cyan-900/60 text-cyan-300 text-[10px] font-mono font-semibold transition-all active:scale-95"
            title="Add Empty Space / Spacer to grid"
          >
            <span className="material-symbols-outlined text-[11px]">add_box</span>
            <span>EMPTY SPACE</span>
          </button>

          <button
            onClick={() => setIsEditMode(!isEditMode)}
            className={`min-h-[40px] flex items-center gap-1 px-2 py-1.5 whitespace-nowrap rounded-full border text-[10px] font-mono font-semibold transition-all active:scale-95 ${
              isEditMode
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                : 'bg-black/40 border-white/10 text-white/70 hover:text-white hover:border-white/20'
            }`}
          >
            <span className="material-symbols-outlined text-[11px]">{isEditMode ? 'lock_open' : 'tune'}</span>
            <span>{isEditMode ? 'DONE EDITING' : 'EDIT LAYOUT'}</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setIsPickerOpen(true)}
        className="min-h-[40px] iris-card w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-primary-fixed-dim/30 text-primary-fixed-dim text-[11px] font-mono-data font-semibold active:scale-[0.98] transition-transform"
      >
        <span className="material-symbols-outlined text-sm">add_box</span>
        Add a widget from your phone
      </button>
      {isPickerOpen && (
        <AppWidgetPicker
          onClose={() => setIsPickerOpen(false)}
          onAdded={(widget) => { setIsPickerOpen(false); if (widget.place === 'home') setActivePage('home') }}
        />
      )}

      {/* Workshop Drawer */}
      {isConfigOpen && (
        <div className="iris-card w-full rounded-2xl p-4 text-xs font-mono-data space-y-4 border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <p className="text-[10px] font-bold text-primary-fixed-dim uppercase tracking-wider">ADD OR REMOVE WIDGETS</p>
            <button
              onClick={onResetLayout}
              className="text-[10px] text-white/40 hover:text-red-400 font-mono tracking-wider flex items-center gap-1 transition-colors"
            >
              <span className="material-symbols-outlined text-[10px]">restart_alt</span>
              RESET LAYOUT
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {allAvailableWidgets.map(w => {
              const isActive = activeWidgetIds.includes(w.id)
              return (
                <button
                  key={w.id}
                  onClick={() => isActive ? onRemoveWidget(w.id) : onAddWidget(w.id)}
                  className={`min-h-[40px] px-2 py-2 rounded-xl border text-[10.5px] text-left transition-all truncate flex items-center justify-between ${
                    isActive
                      ? 'bg-primary-fixed-dim/15 border-primary-fixed-dim/40 text-primary-fixed-dim shadow-[0_0_8px_rgba(var(--primary-rgb),0.15)]'
                      : 'bg-black/30 border-white/10 text-white/50 hover:text-white hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="material-symbols-outlined text-xs opacity-70">{w.icon}</span>
                    <span className="truncate">{w.label}</span>
                  </div>
                  <span className="material-symbols-outlined text-[11px] ml-1 flex-shrink-0">
                    {isActive ? 'check_circle' : 'add_circle'}
                  </span>
                </button>
              )
            })}
          </div>

          <form onSubmit={handleCreate} className="bg-black/30 p-3 rounded-xl border border-white/5 space-y-2.5">
            <p className="text-[10px] font-bold text-primary-fixed-dim uppercase flex items-center gap-1">
              <span className="material-symbols-outlined text-xs">rocket_launch</span>MAKE YOUR OWN WIDGET
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={customTitle}
                onChange={e => setCustomTitle(e.target.value)}
                placeholder="WIDGET TITLE..."
                className="bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-primary-fixed-dim focus:outline-none focus:border-primary-fixed-dim placeholder:text-white/30 font-mono-data"
              />
              <ThemedSelect
                value={customIcon}
                onChange={e => setCustomIcon(e.target.value)}
                className="bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-primary-fixed-dim pr-6 focus:outline-none cursor-pointer font-mono-data"
              >
                <option value="widgets">Default Widgets</option>
                <option value="shield">Security Shield</option>
                <option value="bolt">Power Bolt</option>
                <option value="star">Glowing Star</option>
                <option value="monitoring">Activity Heartbeat</option>
              </ThemedSelect>
            </div>
            <textarea
              value={customContent}
              onChange={e => setCustomContent(e.target.value)}
              placeholder="WIDGET TEXT..."
              className="w-full h-12 bg-black/50 border border-white/10 rounded-lg p-2 text-[11px] text-primary-fixed-dim focus:outline-none focus:border-primary-fixed-dim placeholder:text-white/30 font-mono-data"
            />
            <button
              type="submit"
              className="min-h-[40px] w-full py-1.5 bg-primary-fixed-dim/20 border border-primary-fixed-dim/40 text-primary-fixed-dim text-[10.5px] font-bold rounded-lg hover:bg-primary-fixed-dim/30 transition-all active:scale-[0.98] uppercase"
            >
              ADD WIDGET
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
