import SettingsSection from './SettingsSection'
import { SettingToggle } from './SettingControls'
import { useAIStore } from '../../stores/aiStore'

export default function NeuralSkillsSection({ expandedSections, toggleSection, showDrawerSearch, setShowDrawerSearch }) {
  const voiceEnabled = useAIStore(s => s.voiceEnabled)
  const setVoiceEnabled = useAIStore(s => s.setVoiceEnabled)

  const handleToggleVoice = (v) => {
    setVoiceEnabled(v)
    try { localStorage.setItem('assistant_tts_enabled', v.toString()) } catch {}
  }

  return (
    <SettingsSection title="VOICE & SEARCH" icon="settings_input_component" sectionKey="neuralSkills" expandedSections={expandedSections} toggleSection={toggleSection}>
      <div className="space-y-3 font-mono-data text-xs">
        <SettingToggle label="Spoken replies" sublabel="Read answers aloud" icon="music_note" value={voiceEnabled} onChange={handleToggleVoice} />
        <SettingToggle label="Show Drawer Search Bar" sublabel="Search box at the top of the drawer" icon="search_off" value={showDrawerSearch} onChange={setShowDrawerSearch} />
      </div>
    </SettingsSection>
  )
}
