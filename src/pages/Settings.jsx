import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { SettingsSearchBox, SettingsSearchResults } from './settings/SettingsSearch'
import { SettingsOpen } from './settings/settingsOpen'
import { searchSettings } from '../utils/settingsIndex'
import { revealSetting } from '../utils/revealSetting'
import { useThemeStore } from '../stores/themeStore'
import { useAppStore } from '../stores/appStore'

function Settings({
  geminiKey, setGeminiKey,
  groqKey, setGroqKey,
  isVaultUnlocked, onResetVault, onResetApps,
  llmBackend, setLlmBackend,
  installedApps = [],
  voicePitch, setVoicePitch,
  voiceRate, setVoiceRate,
  powerSaveMode, setPowerSaveMode,
  onTriggerFeatureTour,
  isOpen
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
  const [target, setTarget] = useState(null)
  const settingsScrollRef = useRef(null)
  useRubberBandOverscroll(settingsScrollRef, true)

  const results = useMemo(
    () => searchSettings(settingsSearch, { hiddenSections: isVaultUnlocked ? [] : ['vaultLock'] }),
    [settingsSearch, isVaultUnlocked]
  )
  const openSetting = useCallback((setting) => {
    document.activeElement?.blur()
    setSettingsSearch('')
    setExpandedSections({ [setting.section]: true })
    setTarget({ ...setting })
  }, [])

  const pageTarget = useAppStore(s => s.pageTarget)
  useEffect(() => {
    if (!pageTarget || useAppStore.getState().activePage !== 'settings') return
    useAppStore.getState().setPageTarget(null)
    const [first] = searchSettings(pageTarget)
    if (first) openSetting(first)
    else setSettingsSearch(pageTarget)
  }, [pageTarget, openSetting])

  useEffect(() => (target ? revealSetting(settingsScrollRef.current, target) : undefined), [target])

  const isSearching = settingsSearch.trim() !== ''
  const toggleSection = (key) => setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }))

  return (
    <SettingsOpen.Provider value={isOpen}>
    <div ref={settingsScrollRef} className="relative flex-1 flex flex-col pt-4 pb-28 px-margin z-10 select-none overflow-y-auto no-scrollbar space-y-4">
      <div className="mb-1">
        <h1 className="font-headline-lg text-headline-lg text-primary-fixed-dim neon-glow leading-none">SETTINGS</h1>
        <p className="font-mono-data text-[10.5px] text-on-surface-variant/40 mt-1 uppercase">MAKE IRIS YOUR OWN</p>
      </div>

      <SettingsSearchBox value={settingsSearch} onChange={setSettingsSearch} />

      {isSearching ? <SettingsSearchResults results={results} onOpen={openSetting} /> : (
        <>
          <IrisAssistantHubSection
            expandedSections={expandedSections}
            toggleSection={toggleSection}
            openTab={target?.tab ? target : null}
            llmBackend={llmBackend}
            setLlmBackend={setLlmBackend}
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
          <CopilotSettingsSection expandedSections={expandedSections} toggleSection={toggleSection} />
          <WallpaperThemeSection expandedSections={expandedSections} toggleSection={toggleSection} themeColor={themeColor} setThemeColor={setThemeColor} wallpaper={wallpaper} setWallpaper={setWallpaper} hasCustomWallpaper={hasCustomWallpaper} activeLiveWallpaper={activeLiveWallpaper} setActiveLiveWallpaper={setActiveLiveWallpaper} glassOpacity={glassOpacity} setGlassOpacity={setGlassOpacity} />
          <LayoutConfigSection expandedSections={expandedSections} toggleSection={toggleSection} dpiScale={dpiScale} setDpiScale={setDpiScale} gridColumns={gridColumns} setGridColumns={setGridColumns} gridRows={gridRows} setGridRows={setGridRows} layoutStyle={layoutStyle} setLayoutStyle={setLayoutStyle} homeIconSize={homeIconSize} setHomeIconSize={setHomeIconSize} drawerIconSize={drawerIconSize} setDrawerIconSize={setDrawerIconSize} drawerTextSize={drawerTextSize} setDrawerTextSize={setDrawerTextSize} homeTextSize={homeTextSize} setHomeTextSize={setHomeTextSize} drawerLayout={drawerLayout} setDrawerLayout={setDrawerLayout} dockColumns={dockColumns} setDockColumns={setDockColumns} dockBackground={dockBackground} setDockBackground={setDockBackground} homePages={homePages} setHomePages={setHomePages} />
          <AppIconsSection expandedSections={expandedSections} toggleSection={toggleSection} installedApps={installedApps} />
          <TransitionsSection expandedSections={expandedSections} toggleSection={toggleSection} globalIconTheme={globalIconTheme} setGlobalIconTheme={setGlobalIconTheme} pageTransitionEffect={pageTransitionEffect} setPageTransitionEffect={setPageTransitionEffect} pageTransitionSpeed={pageTransitionSpeed} setPageTransitionSpeed={setPageTransitionSpeed} pageTransitionEasing={pageTransitionEasing} setPageTransitionEasing={setPageTransitionEasing} />
          <TweaksSection expandedSections={expandedSections} toggleSection={toggleSection} glassOpacity={glassOpacity} setGlassOpacity={setGlassOpacity} showAppLabels={showAppLabels} setShowAppLabels={setShowAppLabels} use24HourClock={use24HourClock} setUse24HourClock={setUse24HourClock} fullscreenActive={fullscreenActive} setFullscreenActive={setFullscreenActive} darkGlassTheme={darkGlassTheme} setDarkGlassTheme={setDarkGlassTheme} notifPopupsEnabled={notifPopupsEnabled} setNotifPopupsEnabled={setNotifPopupsEnabled} />

          <div className="border-t border-white/5 pt-4">
            <p className="text-[10.5px] text-white/20 font-mono-data mb-3 uppercase">System Configuration</p>
          </div>

          <GestureSettingsSection expandedSections={expandedSections} toggleSection={toggleSection} installedApps={installedApps} />
          <AppLockSection expandedSections={expandedSections} toggleSection={toggleSection} />
          <BackupRestoreSection expandedSections={expandedSections} toggleSection={toggleSection} />
          <AdvancedSection expandedSections={expandedSections} toggleSection={toggleSection} />
          <PowerSaveSection expandedSections={expandedSections} toggleSection={toggleSection} powerSaveMode={powerSaveMode} setPowerSaveMode={setPowerSaveMode} />
          <FactoryResetSection expandedSections={expandedSections} toggleSection={toggleSection} onResetApps={onResetApps} />
          {isVaultUnlocked && (
            <VaultLockSection expandedSections={expandedSections} toggleSection={toggleSection} onResetVault={onResetVault} />
          )}
          <AboutSection expandedSections={expandedSections} toggleSection={toggleSection} onTriggerFeatureTour={onTriggerFeatureTour} />
        </>
      )}
    </div>
    </SettingsOpen.Provider>
  )
}

export default memo(Settings)
