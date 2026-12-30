import SettingsSection from './SettingsSection'
import NotificationAccessNotice from '../../components/NotificationAccessNotice'
import { SettingOptionGrid, SettingSlider, SettingToggle } from './SettingControls'
import useHapticsSetting from '../../hooks/useHapticsSetting'
import { useNotificationStore } from '../../stores/notificationStore'
import { useThemeStore } from '../../stores/themeStore'

export default function TweaksSection({ expandedSections, toggleSection, glassOpacity, setGlassOpacity, showAppLabels, setShowAppLabels, use24HourClock, setUse24HourClock, fullscreenActive, setFullscreenActive, darkGlassTheme, setDarkGlassTheme, notifPopupsEnabled, setNotifPopupsEnabled }) {
  const [haptics, setHaptics] = useHapticsSetting()
  const notificationDots = useThemeStore(s => s.notificationDots)
  const setNotificationDots = useThemeStore(s => s.setNotificationDots)

  const handlePopupsChange = (value) => {
    setNotifPopupsEnabled(value)
    if (!value) useNotificationStore.getState().dismissActive()
  }

  return (
    <SettingsSection title="DISPLAY" icon="tune" sectionKey="tweaks" expandedSections={expandedSections} toggleSection={toggleSection}>
      <SettingSlider label="Card Glass Opacity" value={glassOpacity} onChange={setGlassOpacity} min="0" max="100" unit="%" />
      <SettingToggle label="Dark Glass Theme (High Contrast Transparency)" sublabel="Darker panels with more contrast" icon="contrast" value={darkGlassTheme} onChange={setDarkGlassTheme} />
      <SettingToggle label="Notch Notification Popups" sublabel="When off, notifications are saved quietly" icon="notifications_paused" value={notifPopupsEnabled} onChange={handlePopupsChange} />
      <div className="space-y-2 pt-3 border-t border-white/5">
        <p className="font-mono-data text-[11px]">Notification Dots</p>
        <p className="font-label-caps text-[10px] text-on-surface-variant/40">Shown on app icons. Needs notification access.</p>
        <SettingOptionGrid
          options={[{ id: 'OFF', label: 'Off' }, { id: 'DOT', label: 'Dot' }, { id: 'NUMBER', label: 'Number' }]}
          value={notificationDots}
          onChange={setNotificationDots}
        />
        {notificationDots !== 'OFF' && <NotificationAccessNotice />}
      </div>
      <SettingToggle label="Haptic Vibration Feedback" sublabel="Vibrate on touch and gestures" icon="vibration" value={haptics} onChange={setHaptics} />
      <SettingToggle label="Show Application Labels" sublabel="App names under icons" icon="label" value={showAppLabels} onChange={setShowAppLabels} />
      <SettingToggle label="Use 24-Hour Clock" sublabel="Show 18:00 instead of 6:00 PM" icon="schedule" value={use24HourClock} onChange={setUse24HourClock} />
      <SettingToggle label="Hide Notification Panel (Fullscreen)" sublabel="Hide the status bar" icon="fullscreen" value={fullscreenActive} onChange={setFullscreenActive} />
    </SettingsSection>
  )
}
