import { useState, useEffect } from 'react'
import SettingsSection from './SettingsSection'
import { SettingToggle, SettingSlider, SettingOptionGrid } from './SettingControls'
import { getCopilotSettings, updateCopilotSettings, previewCopilotTrigger, openSystemSettings } from '../../components/LauncherPlugin'
import { useSettingsOpen } from './settingsOpen'

const PERSONA_MODE_OPTIONS = [
  { id: 'AUTO', label: 'AUTO SMART' },
  { id: 'INTERVIEW', label: 'INTERVIEW' },
  { id: 'STUDENT', label: 'STUDENT' },
]

const TIMEOUT_OPTIONS = [
  { id: 0, label: 'NEVER' },
  { id: 3, label: '3 SEC' },
  { id: 5, label: '5 SEC' },
  { id: 10, label: '10 SEC' },
]

const PILL_SIZE_OPTIONS = [
  { id: 'COMPACT', label: 'COMPACT' },
  { id: 'NORMAL', label: 'NORMAL' },
  { id: 'LARGE', label: 'LARGE' },
]

const EDGE_SIDE_OPTIONS = [
  { id: 'RIGHT', label: 'RIGHT EDGE' },
  { id: 'LEFT', label: 'LEFT EDGE' },
  { id: 'FREE', label: 'FREE DRAG' },
]

const USER_STYLE_OPTIONS = [
  { id: 'NATURAL', label: 'NATURAL' },
  { id: 'CASUAL_LOWER', label: 'CASUAL LOWER' },
  { id: 'EXECUTIVE_PRO', label: 'EXECUTIVE PRO' },
  { id: 'DIRECT', label: 'DIRECT PUNCHY' },
]

export default function CopilotSettingsSection({ expandedSections, toggleSection }) {
  const [settings, setSettings] = useState({
    enabled: true,
    opacity: 55,
    timeoutSec: 3,
    showOnHome: false,
    pillSize: 'NORMAL',
    edgeSide: 'RIGHT',
    autoKeyboard: true,
    onlyWhenTyping: false,
    userStyle: 'NATURAL',
    personaMode: 'AUTO',
    userBio: '',
    userName: '',
    clipboardTrigger: true,
    autoReplies: false,
    copilotStyle: 'KEYBOARD_BAR',
    serviceRunning: true,
  })
  const [bioSaved, setBioSaved] = useState(false)

  const isOpen = useSettingsOpen()

  useEffect(() => {
    if (!isOpen) return
    getCopilotSettings().then((res) => {
      if (res) {
        setSettings((prev) => ({ ...prev, ...res }))
      }
    })
  }, [isOpen])

  const applySetting = async (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }))
    const res = await updateCopilotSettings(patch)
    if (res && typeof res.serviceRunning === 'boolean') {
      setSettings((prev) => ({ ...prev, serviceRunning: res.serviceRunning }))
    }
  }

  const handleSaveBio = () => {
    applySetting({ userName: (settings.userName || '').trim(), userBio: settings.userBio })
    setBioSaved(true)
    setTimeout(() => setBioSaved(false), 2000)
  }

  return (
    <SettingsSection
      title="IRIS COPILOT"
      icon="smart_toy"
      sectionKey="irisCopilot"
      expandedSections={expandedSections}
      toggleSection={toggleSection}
    >
      <div className="space-y-4 font-mono-data text-xs">
        <SettingToggle
          label="Enable Floating Copilot"
          sublabel="Show the Copilot button over other apps"
          icon="smart_toy"
          value={settings.enabled}
          onChange={(v) => applySetting({ enabled: v })}
        />

        <div className="space-y-1.5">
          <SettingToggle
            label="Automatic Reply Suggestions"
            sublabel={settings.autoReplies ? 'Copilot sends messages by itself' : 'Copilot sends text only when you use it'}
            icon="quickreply"
            value={settings.autoReplies}
            onChange={(v) => applySetting({ autoReplies: v })}
          />
          <p className="text-[10px] text-on-surface-variant/60 leading-relaxed">
            {settings.autoReplies
              ? 'Incoming messages with the sender’s name, and with the Keyboard Bar the open chat, go to Gemini, Groq or NVIDIA without a tap. Your writing style, saved memories and notes about the contact can be sent with them.'
              : 'Tap "Suggest replies" on the Keyboard Bar, or open Copilot, when you want ideas. Turn this on to get suggestions without a tap; your messages then go to Gemini, Groq or NVIDIA by themselves.'}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="text-[10.5px] text-primary-fixed/80 uppercase tracking-widest">Copilot Trigger Style</div>
            <button
              type="button"
              onClick={() => previewCopilotTrigger()}
              className="tap-target px-2 py-0.5 rounded bg-primary-fixed/15 border border-primary-fixed/40 text-primary-fixed text-[10px] font-bold uppercase tracking-wider active:scale-95"
            >
              Preview Live
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'KEYBOARD_BAR', label: 'Keyboard Bar', desc: 'Docked strip' },
              { id: 'MINI_ORB', label: 'Mini Bubble', desc: 'Corner orb' },
              { id: 'EDGE_HANDLE', label: 'Slim Edge', desc: 'Thin handle' },
            ].map((opt) => {
              const current = settings.copilotStyle === 'SIDE_PILL' ? 'EDGE_HANDLE' : (settings.copilotStyle || 'KEYBOARD_BAR')
              const active = current === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applySetting({ copilotStyle: opt.id })}
                  className={`min-h-[40px] p-2 rounded-lg border text-left transition-all ${
                    active
                      ? 'bg-primary-fixed/20 border-primary-fixed text-primary-fixed shadow-[0_0_10px_rgba(var(--primary-rgb),0.2)]'
                      : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  <div className="text-[11px] font-bold">{opt.label}</div>
                  <div className="text-[10px] opacity-70">{opt.desc}</div>
                </button>
              )
            })}
          </div>
        </div>

        {!settings.serviceRunning && settings.enabled && (
          <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-between gap-2">
            <span className="text-[10px] text-amber-200">
              Requires IRIS Accessibility Service to display pill &amp; read active screens
            </span>
            <button
              type="button"
              onClick={() => openSystemSettings('accessibility')}
              className="tap-target px-2 py-1 rounded bg-amber-400 text-black font-bold text-[10px] uppercase tracking-wider shrink-0"
            >
              ENABLE
            </button>
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[11px]">Copilot Operating Mode</p>
          <SettingOptionGrid
            options={PERSONA_MODE_OPTIONS}
            value={settings.personaMode}
            onChange={(v) => applySetting({ personaMode: v })}
            columns={3}
          />
          <p className="text-[10px] text-on-surface-variant/45">
            INTERVIEW docks near top camera with Teleprompter &amp; STAR answers; STUDENT enables Problem Solver, Flashcards &amp; Vision Scan. Tap the mode badge in the Copilot header to switch live.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px]">About Me / Role &amp; @Mentions</p>
            <button
              type="button"
              onClick={handleSaveBio}
              className="tap-target px-2 py-0.5 rounded bg-primary-fixed-dim/20 border border-primary-fixed-dim/40 text-primary-fixed-dim text-[10px] font-bold active:scale-95"
            >
              {bioSaved ? 'SAVED!' : 'SAVE PROFILE'}
            </button>
          </div>
          <input
            type="text"
            value={settings.userName || ''}
            onChange={(e) => setSettings((prev) => ({ ...prev, userName: e.target.value }))}
            placeholder="Your name or @mention aliases (e.g. Om, Alex)"
            className="min-h-[40px] w-full bg-black/40 border border-outline-variant/30 rounded px-2.5 py-1.5 text-[10.5px] text-primary-fixed-dim focus:outline-none focus:border-primary-fixed-dim font-mono-data"
          />
          <textarea
            rows={2}
            value={settings.userBio || ''}
            onChange={(e) => setSettings((prev) => ({ ...prev, userBio: e.target.value }))}
            placeholder="e.g. Manager handling server workgroup — stay calm, coordinate/delegate, don't take blame for team issues (Used by Replies, Interview & Student modes)"
            className="w-full bg-black/40 border border-outline-variant/30 rounded px-2.5 py-1.5 text-[10.5px] text-primary-fixed-dim focus:outline-none focus:border-primary-fixed-dim font-mono-data"
          />
        </div>

        <SettingSlider
          label="Pill & Card Opacity"
          value={settings.opacity}
          onChange={(v) => applySetting({ opacity: v })}
          min={15}
          max={95}
          step={5}
          unit="%"
          description="Lower values make the floating pill more transparent"
        />

        <div className="space-y-1.5">
          <p className="text-[11px]">Default Personal Writing Style</p>
          <SettingOptionGrid
            options={USER_STYLE_OPTIONS}
            value={settings.userStyle}
            onChange={(v) => applySetting({ userStyle: v })}
            columns={2}
          />
        </div>

        {settings.copilotStyle === 'KEYBOARD_BAR' && (
          <p className="text-[10px] text-on-surface-variant/45">
            The Keyboard Bar appears and hides with your keyboard. Auto-hide, pill size, edge side, Show on IRIS Home and Show Only When Typing are for Mini Bubble and Slim Edge.
          </p>
        )}

        <div className="space-y-1.5">
          <p className="text-[11px]">Auto-Hide Timeout</p>
          <SettingOptionGrid
            options={TIMEOUT_OPTIONS}
            value={settings.timeoutSec}
            onChange={(v) => applySetting({ timeoutSec: v })}
            columns={4}
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px]">Pill Size</p>
          <SettingOptionGrid
            options={PILL_SIZE_OPTIONS}
            value={settings.pillSize}
            onChange={(v) => applySetting({ pillSize: v })}
            columns={3}
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px]">Edge Dock Side</p>
          <SettingOptionGrid
            options={EDGE_SIDE_OPTIONS}
            value={settings.edgeSide}
            onChange={(v) => applySetting({ edgeSide: v })}
            columns={3}
          />
        </div>

        <SettingToggle
          label="Clipboard Smart Trigger"
          sublabel="Offer actions when you copy text"
          icon="content_paste"
          value={settings.clipboardTrigger}
          onChange={(v) => applySetting({ clipboardTrigger: v })}
        />

        <SettingToggle
          label="Show on IRIS Home"
          sublabel="Also show it on the IRIS home screen"
          icon="home"
          value={settings.showOnHome}
          onChange={(v) => applySetting({ showOnHome: v })}
        />

        <SettingToggle
          label="Show Only When Typing"
          sublabel="Show only while you are typing"
          icon="keyboard"
          value={settings.onlyWhenTyping}
          onChange={(v) => applySetting({ onlyWhenTyping: v })}
        />

        <SettingToggle
          label="Auto-Open Keyboard on Ask"
          sublabel="Open the keyboard for your own question"
          icon="keyboard_arrow_up"
          value={settings.autoKeyboard}
          onChange={(v) => applySetting({ autoKeyboard: v })}
        />
      </div>
    </SettingsSection>
  )
}
