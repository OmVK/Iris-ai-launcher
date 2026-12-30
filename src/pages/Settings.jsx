import { useState, useRef, useEffect } from 'react'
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
import { useAppStore } from '../stores/appStore'

export default function Settings({
  geminiKey, setGeminiKey,
  geminiModel, setGeminiModel,
  groqKey, setGroqKey,
  isVaultUnlocked, onResetVault, onResetApps,
  llmBackend, setLlmBackend,
  installedApps = [],
  voicePitch, setVoicePitch,
  voiceRate, setVoiceRate,
  powerSaveMode, setPowerSaveMode,
  onTriggerFeatureTour
}) {
  const { 
    dpiScale, setDpiScale, gridColumns, setGridColumns, gridRows, setGridRows,
    homeIconSize, setHomeIconSize, drawerIconSize, setDrawerIconSize, drawerTextSize, setDrawerTextSize,
    homeTextSize, setHomeTextSize, layoutStyle, setLayoutStyle, glassOpacity, setGlassOpacity,
    themeColor, setThemeColor, wallpaper, setWallpaper, hasCustomWallpaper,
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
  const pageTarget = useAppStore(s => s.pageTarget)
  useEffect(() => {
    if (!pageTarget) return
    useAppStore.getState().setPageTarget(null)
    setSettingsSearch(pageTarget)
  }, [pageTarget])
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
        <h1 className="font-headline-lg text-headline-lg text-primary-fixed-dim neon-glow leading-none">SETTINGS</h1>
        <p className="font-mono-data text-[10.5px] text-on-surface-variant/40 mt-1 uppercase">MAKE IRIS YOUR OWN</p>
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

      {matchesFilter('iris home ai assistant wake roles voice tts api keys gemini groq nvidia ollama model wrist shake hey iris dock hold speech pitch rate speed spoken replies haptic vibration drawer search memory web search incognito default launcher') && (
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
      {matchesFilter('copilot automatic replies suggestions privacy floating pull tab keyboard reply summarize vision clipboard persona opacity auto-hide timeout pill size edge writing style') && (
        <CopilotSettingsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('wallpaper theme color live wallpaper dynamic material you photo blur vignette daily rotation presets') && (
        <WallpaperThemeSection expandedSections={effectiveExpanded} toggleSection={toggleSection} themeColor={themeColor} setThemeColor={setThemeColor} wallpaper={wallpaper} setWallpaper={setWallpaper} hasCustomWallpaper={hasCustomWallpaper} activeLiveWallpaper={activeLiveWallpaper} setActiveLiveWallpaper={setActiveLiveWallpaper} glassOpacity={glassOpacity} setGlassOpacity={setGlassOpacity} />
      )}
      {matchesFilter('layout config dpi zoom grid columns rows icon size text size dock background drawer home pages dynamic island camera cutout notch position') && (
        <LayoutConfigSection expandedSections={effectiveExpanded} toggleSection={toggleSection} dpiScale={dpiScale} setDpiScale={setDpiScale} gridColumns={gridColumns} setGridColumns={setGridColumns} gridRows={gridRows} setGridRows={setGridRows} layoutStyle={layoutStyle} setLayoutStyle={setLayoutStyle} homeIconSize={homeIconSize} setHomeIconSize={setHomeIconSize} drawerIconSize={drawerIconSize} setDrawerIconSize={setDrawerIconSize} drawerTextSize={drawerTextSize} setDrawerTextSize={setDrawerTextSize} homeTextSize={homeTextSize} setHomeTextSize={setHomeTextSize} drawerLayout={drawerLayout} setDrawerLayout={setDrawerLayout} dockColumns={dockColumns} setDockColumns={setDockColumns} dockBackground={dockBackground} setDockBackground={setDockBackground} homePages={homePages} setHomePages={setHomePages} />
      )}
      {matchesFilter('app icons icon pack custom icon zip') && (
        <AppIconsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} installedApps={installedApps} />
      )}
      {matchesFilter('transitions animation speed easing spring screen effect icon theme style') && (
        <TransitionsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} globalIconTheme={globalIconTheme} setGlobalIconTheme={setGlobalIconTheme} pageTransitionEffect={pageTransitionEffect} setPageTransitionEffect={setPageTransitionEffect} pageTransitionSpeed={pageTransitionSpeed} setPageTransitionSpeed={setPageTransitionSpeed} pageTransitionEasing={pageTransitionEasing} setPageTransitionEasing={setPageTransitionEasing} />
      )}
      {matchesFilter('tweaks display app labels 24h 24-hour clock fullscreen status bar dark glass opacity notification popups dots badges haptics vibration') && (
        <TweaksSection expandedSections={effectiveExpanded} toggleSection={toggleSection} glassOpacity={glassOpacity} setGlassOpacity={setGlassOpacity} showAppLabels={showAppLabels} setShowAppLabels={setShowAppLabels} use24HourClock={use24HourClock} setUse24HourClock={setUse24HourClock} fullscreenActive={fullscreenActive} setFullscreenActive={setFullscreenActive} darkGlassTheme={darkGlassTheme} setDarkGlassTheme={setDarkGlassTheme} notifPopupsEnabled={notifPopupsEnabled} setNotifPopupsEnabled={setNotifPopupsEnabled} />
      )}

      <div className="border-t border-white/5 pt-4">
        <p className="text-[10.5px] text-white/20 font-mono-data mb-3 uppercase">System Configuration</p>
      </div>

      {matchesFilter('gestures swipe double tap long press two finger pinch dock hold') && (
        <GestureSettingsSection expandedSections={effectiveExpanded} toggleSection={toggleSection} installedApps={installedApps} />
      )}
      {matchesFilter('app lock timeout security privacy chrono pin biometric screen off notification shield') && (
        <AppLockSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('backup restore automatic daily weekly monthly folder export import json password encrypt factory reset') && (
        <BackupRestoreSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('advanced developer debug accessibility permissions crash logs haptic vibration notification popups overlay usage') && (
        <AdvancedSection expandedSections={effectiveExpanded} toggleSection={toggleSection} />
      )}
      {matchesFilter('power save battery performance mode live wallpaper blur') && (
        <PowerSaveSection expandedSections={effectiveExpanded} toggleSection={toggleSection} powerSaveMode={powerSaveMode} setPowerSaveMode={setPowerSaveMode} />
      )}
      {matchesFilter('factory reset apps wipe defaults hidden home') && (
        <FactoryResetSection expandedSections={effectiveExpanded} toggleSection={toggleSection} onResetApps={onResetApps} />
      )}
      {isVaultUnlocked && matchesFilter('vault lock chrono auto lock security') && (
        <VaultLockSection expandedSections={effectiveExpanded} toggleSection={toggleSection} onResetVault={onResetVault} />
      )}
      {matchesFilter('about version feature tour info check for updates automatic patch') && (
        <AboutSection expandedSections={effectiveExpanded} toggleSection={toggleSection} onTriggerFeatureTour={onTriggerFeatureTour} />
      )}
    </div>
  )
}
