import { useState, useRef } from 'react'
import useRubberBandOverscroll from '../hooks/useRubberBandOverscroll'
import WallpaperThemeSection from './settings/WallpaperThemeSection'
import IrisAssistantHubSection from './settings/IrisAssistantHubSection'
import LayoutConfigSection from './settings/LayoutConfigSection'
import AppIconsSection from './settings/AppIconsSection'
import TransitionsSection from './settings/TransitionsSection'
import CopilotSettingsSection from './settings/CopilotSettingsSection'
import TweaksSection from './settings/TweaksSection'
import PowerSaveSection from './settings/PowerSaveSection'
import FactoryResetSection from './settings/FactoryResetSection'
import VaultLockSection from './settings/VaultLockSection'
import AboutSection from './settings/AboutSection'
import BackupRestoreSection from './settings/BackupRestoreSection'
import GestureSettingsSection from './settings/GestureSettingsSection'
import AppLockSection from './settings/AppLockSection'
import AdvancedSection from './settings/AdvancedSection'
import { useThemeStore } from '../stores/themeStore'

export default function Settings({
  geminiKey, setGeminiKey,
  geminiModel, setGeminiModel,
  groqKey, setGroqKey,
  isVaultUnlocked, onResetVault, onResetApps,
  llmBackend, setLlmBackend,
  installedApps = [], setInstalledApps,
  voicePitch, setVoicePitch,
  voiceRate, setVoiceRate,
  powerSaveMode, setPowerSaveMode,
  onTriggerFeatureTour
}) {
  const { 
    dpiScale, setDpiScale, gridColumns, setGridColumns, gridRows, setGridRows,
    homeIconSize, setHomeIconSize, drawerIconSize, setDrawerIconSize, drawerTextSize, setDrawerTextSize,
    homeTextSize, setHomeTextSize, layoutStyle, setLayoutStyle, glassOpacity, setGlassOpacity,
    themeColor, setThemeColor, wallpaper, setWallpaper, hasCustomWallpaper, setHasCustomWallpaper,
    showAppLabels, setShowAppLabels, showDrawerSearch, setShowDrawerSearch, activeLiveWallpaper, setActiveLiveWallpaper,
    fullscreenActive, setFullscreenActive, globalIconTheme, setGlobalIconTheme, use24HourClock, setUse24HourClock,
    pageTransitionEffect, setPageTransitionEffect, pageTransitionSpeed, setPageTransitionSpeed,
    pageTransitionEasing, setPageTransitionEasing, drawerLayout, setDrawerLayout,
    darkGlassTheme, setDarkGlassTheme, homePages, setHomePages,
    dockColumns, setDockColumns, dockBackground, setDockBackground,
    notifPopupsEnabled, setNotifPopupsEnabled
  } = useThemeStore()
  const [expandedSections, setExpandedSections] = useState({
    irisAssistantHub: false, wallpaperTheme: false, layoutConfig: false,
    appIcons: false, transitions: false, irisCopilot: false, tweaks: false,
    powerSave: false, factoryReset: false, vaultLock: false, about: false,
    gestures: false, appLock: false, backupRestore: false, advanced: false,
  })
  const [settingsSearch, setSettingsSearch] = useState('')
  const [searchCollapsed, setSearchCollapsed] = useState({})
  const settingsScrollRef = useRef(null)
  useRubberBandOverscroll(settingsScrollRef, true)

  const q = settingsSearch.trim().toLowerCase()
  const toggleSection = (key) => {
    if (q) {
      setSearchCollapsed(prev => ({ ...prev, [key]: !prev[key] }))
      return
    }
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }))
  }
  const matchesFilter = (keywords) => !q || keywords.toLowerCase().includes(q)
  const effectiveExpanded = q
    ? Object.fromEntries(Object.keys(expandedSections).map((k) => [k, !searchCollapsed[k]]))
    : expandedSections

  return (
    <div ref={settingsScrollRef} className="relative flex-1 flex flex-col pt-4 pb-28 px-margin z-10 select-none overflow-y-auto no-scrollbar space-y-4">
      <div className="mb-1">
        <h1 className="font-headline-lg text-headline-lg text-primary-fixed-dim neon-glow leading-none">CORE-SETTINGS</h1>
        <p className="font-mono-data text-[9px] text-on-surface-variant/40 mt-1 uppercase">UNAUTHORIZED MODIFICATION MAY CAUSE SYSTEM INSTABILITY</p>
      </div>

      <div className="glass-chip glass-border rounded-xl px-3.5 py-2 flex items-center gap-2.5 border border-white/10">
        <span className="material-symbols-outlined text-primary-fixed-dim text-sm">search</span>
        <input
          type="text"
          value={settingsSearch}
          onChange={e => {
            setSettingsSearch(e.target.value)
            if (!e.target.value.trim()) setSearchCollapsed({})
          }}
          placeholder="Search settings (AI, Copilot, Theme, Gestures, Vault, Backup...)"
          className="bg-transparent border-none focus:outline-none w-full text-[11px] font-mono-data text-white placeholder:text-white/35"
        />
        {settingsSearch && (
          <button type="button" onClick={() => { setSettingsSearch(''); setSearchCollapsed({}) }} className="material-symbols-outlined text-white/50 hover:text-white text-sm">close</button>
        )}
      </div>

      {matchesFilter('iris home ai assistant wake roles voice tts api keys gemini groq nvidia model wrist shake hey iris dock hold') && (
        <IrisAssistantHubSection
          expandedSections={effectiveExpanded}
          toggleSection={toggleSection}
          llmBackend={llmBackend}
          setLlmBackend={setLlmBackend}
          geminiModel={geminiModel}
          setGeminiModel={setGeminiModel}
          geminiKey={geminiKey}
          setGeminiKey={setGeminiKey}
          groqKey={groqKey}
          setGroqKey={setGroqKey}
          voicePitch={voicePitch}
          setVoicePitch={setVoicePitch}
          voiceRate={voiceRate}
          setVoiceRate={setVoiceRate}
          showDrawerSearch={showDrawerSearch}
          setShowDrawerSearch={setShowDrawerSearch}
        />
      )}
      {matchesFilter('copilot floating pull tab keyboard reply summarize vision clipboard persona') && (
        <CopilotSettingsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('wallpaper theme color live wallpaper glass opacity dynamic material you') && (
        <WallpaperThemeSection expandedSections={effectiveExpanded} toggleSection={toggleSection} themeColor={themeColor} setThemeColor={setThemeColor} wallpaper={wallpaper} setWallpaper={setWallpaper} hasCustomWallpaper={hasCustomWallpaper} setHasCustomWallpaper={setHasCustomWallpaper} activeLiveWallpaper={activeLiveWallpaper} setActiveLiveWallpaper={setActiveLiveWallpaper} glassOpacity={glassOpacity} setGlassOpacity={setGlassOpacity} />
      )}
      {matchesFilter('layout config dpi grid columns rows icon size text size dock drawer pages') && (
        <LayoutConfigSection expandedSections={effectiveExpanded} toggleSection={toggleSection} dpiScale={dpiScale} setDpiScale={setDpiScale} gridColumns={gridColumns} setGridColumns={setGridColumns} gridRows={gridRows} setGridRows={setGridRows} layoutStyle={layoutStyle} setLayoutStyle={setLayoutStyle} homeIconSize={homeIconSize} setHomeIconSize={setHomeIconSize} drawerIconSize={drawerIconSize} setDrawerIconSize={setDrawerIconSize} drawerTextSize={drawerTextSize} setDrawerTextSize={setDrawerTextSize} homeTextSize={homeTextSize} setHomeTextSize={setHomeTextSize} drawerLayout={drawerLayout} setDrawerLayout={setDrawerLayout} dockColumns={dockColumns} setDockColumns={setDockColumns} dockBackground={dockBackground} setDockBackground={setDockBackground} homePages={homePages} setHomePages={setHomePages} />
      )}
      {matchesFilter('app icons icon pack custom icon shape') && (
        <AppIconsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} installedApps={installedApps} setInstalledApps={setInstalledApps} />
      )}
      {matchesFilter('transitions animation speed easing spring icon theme') && (
        <TransitionsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} globalIconTheme={globalIconTheme} setGlobalIconTheme={setGlobalIconTheme} pageTransitionEffect={pageTransitionEffect} setPageTransitionEffect={setPageTransitionEffect} pageTransitionSpeed={pageTransitionSpeed} setPageTransitionSpeed={setPageTransitionSpeed} pageTransitionEasing={pageTransitionEasing} setPageTransitionEasing={setPageTransitionEasing} />
      )}
      {matchesFilter('tweaks labels 24h clock fullscreen dark glass notification popups haptics') && (
        <TweaksSection expandedSections={effectiveExpanded} toggleSection={toggleSection} glassOpacity={glassOpacity} setGlassOpacity={setGlassOpacity} showAppLabels={showAppLabels} setShowAppLabels={setShowAppLabels} use24HourClock={use24HourClock} setUse24HourClock={setUse24HourClock} fullscreenActive={fullscreenActive} setFullscreenActive={setFullscreenActive} darkGlassTheme={darkGlassTheme} setDarkGlassTheme={setDarkGlassTheme} notifPopupsEnabled={notifPopupsEnabled} setNotifPopupsEnabled={setNotifPopupsEnabled} />
      )}

      <div className="border-t border-white/5 pt-4">
        <p className="text-[9px] text-white/20 font-mono-data mb-3 uppercase">System Configuration</p>
      </div>

      {matchesFilter('gestures swipe double tap long press two finger') && (
        <GestureSettingsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} installedApps={installedApps} />
      )}
      {matchesFilter('app lock security privacy chrono pin biometric') && (
        <AppLockSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('backup restore export import json') && (
        <BackupRestoreSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('advanced developer debug accessibility permissions') && (
        <AdvancedSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('power save battery performance mode') && (
        <PowerSaveSection expandedSections={effectiveExpanded} toggleSection={toggleSection} powerSaveMode={powerSaveMode} setPowerSaveMode={setPowerSaveMode} />
      )}
      {matchesFilter('factory reset wipe defaults') && (
        <FactoryResetSection expandedSections={effectiveExpanded} toggleSection={toggleSection} onResetApps={onResetApps} />
      )}
      {isVaultUnlocked && matchesFilter('vault lock chrono auto lock security') && (
        <VaultLockSection expandedSections={effectiveExpanded} toggleSection={toggleSection} onResetVault={onResetVault} />
      )}
      {matchesFilter('about version feature tour info') && (
        <AboutSection expandedSections={effectiveExpanded} toggleSection={toggleSection} onTriggerFeatureTour={onTriggerFeatureTour} />
      )}

      <div className="py-2 border-t border-outline-variant/20 space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-primary-fixed-dim" />
          <span className="font-label-caps text-[8px] text-primary-fixed-dim/60 font-bold">KERNEL_SECURE_BOOT_VERIFIED</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-primary-fixed-dim" />
          <span className="font-label-caps text-[8px] text-primary-fixed-dim/60 font-bold">NEURAL_SYNC_ESTABLISHED</span>
        </div>
      </div>
    </div>
  )
}
