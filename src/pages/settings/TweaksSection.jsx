import SettingsSection from './SettingsSection'
import { SettingSlider, SettingToggle } from './SettingControls'
import useHapticsSetting from '../../hooks/useHapticsSetting'
import { useNotificationStore } from '../../stores/notificationStore'

export default function TweaksSection({ expandedSections, toggleSection, glassOpacity, setGlassOpacity, showAppLabels, setShowAppLabels, use24HourClock, setUse24HourClock, fullscreenActive, setFullscreenActive, darkGlassTheme, setDarkGlassTheme, notifPopupsEnabled, setNotifPopupsEnabled }) {
  const [haptics, setHaptics] = useHapticsSetting()

  const handlePopupsChange = (value) => {
    setNotifPopupsEnabled(value)
    if (!value) useNotificationStore.getState().dismissActive()
  }

  return (
    <SettingsSection title="DISPLAY" icon="tune" sectionKey="tweaks" expandedSections={expandedSections} toggleSection={toggleSection}>
      <SettingSlider label="Card Glass Opacity" value={glassOpacity} onChange={setGlassOpacity} min="0" max="100" unit="%" />
      <SettingToggle label="Dark Glass Theme (High Contrast Transparency)" sublabel="Darker panels with more contrast" icon="contrast" value={darkGlassTheme} onChange={setDarkGlassTheme} />
      <SettingToggle label="Notch Notification Popups" sublabel="When off, notifications are saved quietly" icon="notifications_paused" value={notifPopupsEnabled} onChange={handlePopupsChange} />
      <SettingToggle label="Haptic Vibration Feedback" sublabel="Vibrate on touch and gestures" icon="vibration" value={haptics} onChange={setHaptics} />
      <SettingToggle label="Show Application Labels" sublabel="App names under icons" icon="label" value={showAppLabels} onChange={setShowAppLabels} />
      <SettingToggle label="Use 24-Hour Clock" sublabel="Show 18:00 instead of 6:00 PM" icon="schedule" value={use24HourClock} onChange={setUse24HourClock} />
      <SettingToggle label="Hide Notification Panel (Fullscreen)" sublabel="Hide the status bar" icon="fullscreen" value={fullscreenActive} onChange={setFullscreenActive} />
    </SettingsSection>
  )
}
