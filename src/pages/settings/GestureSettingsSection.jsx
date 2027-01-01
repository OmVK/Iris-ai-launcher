import { useState, useEffect, useCallback } from 'react'
import SettingsSection from './SettingsSection'
import { isAccessibilityServiceEnabled, openPermissionSettings } from '../../components/LauncherPlugin'
import { useThemeStore } from '../../stores/themeStore'
import { useAIStore } from '../../stores/aiStore'
import { GESTURE_MAP_EVENT, loadGestureMap, saveGestureMap } from '../../utils/gestureMap'
import { useSettingsOpen } from './settingsOpen'

const GESTURE_SLOTS = [
  { id: 'swipe_up', label: 'Swipe Up', icon: 'swipe_up', surface: 'home' },
  { id: 'swipe_down', label: 'Swipe Down', icon: 'swipe_down', surface: 'home' },
  { id: 'swipe_left', label: 'Swipe Left', icon: 'swipe_left', surface: 'home' },
  { id: 'swipe_right', label: 'Swipe Right', icon: 'swipe_right', surface: 'home' },
  { id: 'double_tap', label: 'Double Tap', icon: 'touch_app', surface: 'home' },
  { id: 'long_press_empty', label: 'Long Press Empty', icon: 'back_hand', surface: 'home' },
  { id: 'pinch_in', label: 'Pinch In', icon: 'pinch', surface: 'home' },
  { id: 'two_finger_swipe_up', label: 'Two-Finger Swipe Up', icon: 'swipe_up', surface: 'home' },
  { id: 'two_finger_swipe_down', label: 'Two-Finger Swipe Down', icon: 'swipe_down', surface: 'home' },
]

const GESTURE_ACTIONS = [
  { id: 'open_home', label: 'Home' },
  { id: 'open_drawer', label: 'Open Drawer' },
  { id: 'open_search', label: 'Open Search' },
  { id: 'assistant', label: 'Iris Assistant' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'quick_settings', label: 'Quick Settings' },
  { id: 'recents', label: 'Recent Tasks' },
  { id: 'launch_app', label: 'Launch App' },
  { id: 'do_nothing', label: 'Do Nothing' },
]

export default function GestureSettingsSection({ expandedSections, toggleSection, installedApps = [] }) {
  const [a11yEnabled, setA11yEnabled] = useState(false)
  const [gestureMap, setGestureMap] = useState(loadGestureMap)
  const [selectingAppSlot, setSelectingAppSlot] = useState(null)
  const dockHoldAssistant = useThemeStore(s => s.dockHoldAssistant)

  useEffect(() => {
    const sync = () => setGestureMap(loadGestureMap())
    window.addEventListener(GESTURE_MAP_EVENT, sync)
    return () => window.removeEventListener(GESTURE_MAP_EVENT, sync)
  }, [])

  const isOpen = useSettingsOpen()

  useEffect(() => {
    if (isOpen) checkAccessibility()
  }, [isOpen])

  async function checkAccessibility() {
    const enabled = await isAccessibilityServiceEnabled()
    setA11yEnabled(enabled)
  }

  const handleGestureChange = useCallback((gestureId, actionId) => {
    if (actionId === 'launch_app') {
      setSelectingAppSlot(gestureId)
      return
    }
    setSelectingAppSlot(null)
    saveGestureMap({ ...loadGestureMap(), [gestureId]: { action: actionId } })
  }, [])

  const handleSelectCustomApp = useCallback((gestureId, app) => {
    saveGestureMap({ ...loadGestureMap(), [gestureId]: { action: 'launch_app', packageId: app.packageId, appName: app.label } })
    setSelectingAppSlot(null)
  }, [])

  const activeCount = Object.values(gestureMap).filter(g => g?.action && g.action !== 'do_nothing').length

  return (
    <SettingsSection title="GESTURES" icon="back_hand" sectionKey="gestures" expandedSections={expandedSections} toggleSection={toggleSection} badge={`${activeCount} ACTIVE`}>
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-primary-fixed/5 border border-primary-fixed/20 flex items-center gap-2.5">
          <span className="material-symbols-outlined text-primary-fixed text-sm flex-shrink-0">home</span>
          <p className="text-[11px] text-white/70 font-mono-data">
            <strong className="text-primary-fixed">HOME SCREEN GESTURES:</strong> Gestures trigger strictly on the Home screen to avoid touch conflicts while browsing the App Drawer, Widgets, and Settings.
          </p>
        </div>

        {/* Bottom Dock Hold Shortcut Toggle */}
        <div className="rounded-xl p-3 bg-black/35 border border-white/10" style={{ contain: 'content' }}>
          <div className="flex items-center justify-between group">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center border border-white/5 shrink-0">
                <span className="material-symbols-outlined text-primary-fixed-dim text-sm">smart_toy</span>
              </div>
              <div className="min-w-0 pr-2">
                <p className="font-mono-data text-[11px] text-white/90">DOCK HOLD ASSISTANT</p>
                <p className="font-label-caps text-[10px] text-on-surface-variant/50 leading-relaxed">
                  Hold bottom dock to launch offline voice assistant. Keep disabled to prevent gesture collisions with Android Recent Apps on devices like Samsung S24 Ultra.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dockHoldAssistant}
              aria-label="Dock hold assistant"
              onClick={() => useAIStore.getState().setAssistantActivationMode(dockHoldAssistant ? 'SYSTEM_ASSIST' : 'DOCK_HOLD')}
              className={`tap-target w-9 h-5 rounded-full relative transition-colors shrink-0 ${dockHoldAssistant ? 'bg-primary-fixed-dim/40' : 'bg-white/10'}`}
            >
              <div className={`absolute top-[3px] w-3.5 h-3.5 rounded-full bg-white transition-all ${dockHoldAssistant ? 'right-[3px]' : 'left-[3px]'}`} />
            </button>
          </div>
        </div>

        {!a11yEnabled && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <div className="flex items-center gap-2 mb-2">
              <span className="material-symbols-outlined text-amber-400 text-sm">accessibility_new</span>
              <p className="text-[11px] text-amber-400 font-mono-data font-semibold">ACCESSIBILITY SERVICE REQUIRED</p>
            </div>
            <p className="text-[11px] text-white/40 font-mono-data mb-2">
              Enable the IRIS accessibility service for advanced gestures, screen capture, and recents task switcher.
            </p>
            <button
              onClick={() => openPermissionSettings('BIND_ACCESSIBILITY_SERVICE')}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-400 text-[11px] font-mono-data hover:bg-amber-500/30 transition-all"
            >
              OPEN ACCESSIBILITY SETTINGS
            </button>
          </div>
        )}

        <div className="space-y-3">
          {GESTURE_SLOTS.map(slot => {
            const currentGesture = gestureMap[slot.id]
            const isLaunchApp = currentGesture?.action === 'launch_app'
            const actionLabel = isLaunchApp
              ? (currentGesture?.appName ? `App: ${currentGesture.appName}` : 'Select App')
              : (GESTURE_ACTIONS.find(a => a.id === currentGesture?.action)?.label || 'Do Nothing')

            return (
              <div key={slot.id} className="rounded-xl p-3 bg-black/35 border border-white/5" style={{ contain: 'content' }}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-white/40 text-sm">{slot.icon}</span>
                    <span className="text-xs text-white/70 font-mono-data">{slot.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-white/20 font-mono-data px-1.5 py-0.5 rounded bg-white/5">{slot.surface}</span>
                    <span className="text-[10.5px] text-primary-fixed-dim font-mono-data font-semibold">
                      {actionLabel}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {GESTURE_ACTIONS.map(action => (
                    <button
                      key={action.id}
                      onClick={() => handleGestureChange(slot.id, action.id)}
                      className={`min-h-[40px] py-1.5 px-1.5 rounded-lg text-[10px] font-mono-data transition-all ${
                        gestureMap[slot.id]?.action === action.id
                          ? 'bg-[rgba(var(--primary-rgb),0.2)] text-[var(--primary-color)] border border-[var(--primary-color)]/30 font-bold'
                          : 'bg-white/5 text-white/40 hover:bg-white/10 border border-transparent'
                      }`}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>

                {/* Custom App Selector Modal Dropdown for this Slot */}
                {selectingAppSlot === slot.id && (
                  <div className="mt-3 p-2 rounded-lg bg-black/80 border border-primary-fixed-dim/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-primary-fixed-dim font-mono-data font-bold">SELECT APP FOR {slot.label.toUpperCase()}</span>
                      <button onClick={() => setSelectingAppSlot(null)} className="tap-target text-xs text-white/50 hover:text-white">✕</button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1 no-scrollbar">
                      {installedApps.length > 0 ? (
                        installedApps.map(app => (
                          <button
                            key={app.packageId}
                            onClick={() => handleSelectCustomApp(slot.id, app)}
                            className="tap-target w-full text-left px-2 py-1 rounded flex items-center gap-2 hover:bg-white/10 text-white/80 text-[11px] font-mono-data"
                          >
                            {app.icon && typeof app.icon === 'string' && (app.icon.startsWith('data:') || app.icon.startsWith('http') || app.icon.startsWith('/')) && (
                              <img src={app.icon} className="w-4 h-4 rounded object-contain shrink-0" alt="" loading="lazy" />
                            )}
                            <span className="truncate">{app.label}</span>
                          </button>
                        ))
                      ) : (
                        <p className="text-[10.5px] text-white/40 font-mono-data p-2 text-center">No installed applications found</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </SettingsSection>
  )
}
