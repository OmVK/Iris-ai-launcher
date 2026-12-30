export const SECTIONS = {
  irisAssistantHub: { title: 'IRIS Home & AI Assistant', icon: 'smart_toy' },
  irisCopilot: { title: 'IRIS Copilot', icon: 'smart_toy' },
  wallpaperTheme: { title: 'Wallpaper & Colors', icon: 'palette' },
  layoutConfig: { title: 'Layout & Grid', icon: 'grid_goldenratio' },
  appIcons: { title: 'App Icons & Icon Packs', icon: 'settings_applications' },
  transitions: { title: 'Screen Transitions', icon: 'animation' },
  tweaks: { title: 'Display', icon: 'tune' },
  gestures: { title: 'Gestures', icon: 'back_hand' },
  appLock: { title: 'App Lock & Privacy Shield', icon: 'lock' },
  backupRestore: { title: 'Backup & Restore', icon: 'backup' },
  advanced: { title: 'Advanced & System Haptics', icon: 'tune' },
  powerSave: { title: 'Power Save Mode', icon: 'battery_saver' },
  factoryReset: { title: 'Reset Apps', icon: 'settings_backup_restore' },
  vaultLock: { title: 'Secure Private Vault', icon: 'lock_open' },
  about: { title: 'About IRIS Launcher', icon: 'info' },
}

const group = (section, tab, rows) => rows.map(([label, words, find = label, or]) => ({
  id: `${section}:${tab || ''}:${label}`, section, tab, label, words, find, or,
}))

export const SETTINGS = [
  ...group('irisAssistantHub', 'HOME_ROLES', [
    ['Default home app', 'default launcher home screen set as', 'Default Home Launcher'],
    ['Default digital assistant', 'google assistant power button corner swipe'],
    ['Floating assistant', 'test wake overlay talk'],
    ['How IRIS wakes up', 'activation method wake hey iris voice wrist shake dock hold gesture microphone mic', 'Choose 1 primary AI activation method'],
    ['Wrist shake sensitivity', 'flick strength light firm', 'Wrist Shake Sensitivity', 'Wrist Shake'],
    ['Spoken voice replies', 'read aloud sound mute speak talk volume', 'Spoken Voice Replies'],
    ['App drawer search bar', 'find apps search box show hide', 'Show App Drawer Search Bar'],
  ]),
  ...group('irisAssistantHub', 'AI_BRAIN', [
    ['Chat style', 'persona mode coder tutor research commander personality', 'Unified Home & Iris AI Persona Mode'],
    ['Web search in answers', 'internet online duckduckgo wikipedia sources', 'Live Web Search Citations'],
    ['Incognito mode', 'private history not saved trace', 'Incognito Zero-Trace Mode'],
    ['AI engine', 'gemini nano groq nvidia model service offline local provider', 'AI Service for Home & Chat'],
  ]),
  ...group('irisAssistantHub', 'VOICE_TTS', [
    ['Voice engine', 'speech tts cartesia piper google provider', 'Active Speech Engine Provider'],
    ['Voice', 'female male british narrator sound timbre speaker', 'Voice Engine Timbre & Profile'],
    ['Voice pitch', 'high low tone'],
    ['Speech speed', 'rate faster slower talking', 'Speech Rate (Speed)'],
  ]),
  ...group('irisAssistantHub', 'API_KEYS', [
    ['Gemini API key', 'google token secret', 'GEMINI_API_KEY'],
    ['Groq API key', 'token secret', 'GROQ_API_KEY'],
    ['NVIDIA API key', 'nim token secret', 'NVIDIA_NIM_API_KEY'],
    ['Delete API keys', 'wipe remove clear', 'Wipe Keys'],
  ]),
  ...group('irisAssistantHub', 'MEMORY', [
    ['Saved memories', 'remember facts forget clear about me', 'Clear All', 'No saved memories yet'],
  ]),
  ...group('irisCopilot', null, [
    ['Copilot on or off', 'enable disable floating button bubble', 'Enable Floating Copilot'],
    ['Automatic reply suggestions', 'auto reply messages privacy whatsapp'],
    ['Copilot button style', 'keyboard bar mini bubble orb slim edge trigger', 'Copilot Trigger Style'],
    ['Copilot mode', 'operating auto smart interview student', 'Copilot Operating Mode'],
    ['About me and mentions', 'role name profile @', 'About Me / Role'],
    ['Copilot opacity', 'transparent see through pill card', 'Pill & Card Opacity'],
    ['Writing style', 'tone casual natural executive direct personal', 'Default Personal Writing Style'],
    ['Copilot auto-hide', 'timeout seconds disappear', 'Auto-Hide Timeout'],
    ['Copilot size', 'pill small large compact', 'Pill Size'],
    ['Copilot side', 'edge left right dock drag', 'Edge Dock Side'],
    ['Clipboard trigger', 'copy text paste actions', 'Clipboard Smart Trigger'],
    ['Show Copilot on Home', 'home screen', 'Show on IRIS Home'],
    ['Show only when typing', 'keyboard'],
    ['Open keyboard on Ask', 'auto question', 'Auto-Open Keyboard on Ask'],
  ]),
  ...group('wallpaperTheme', null, [
    ['Theme color', 'colour accent neon cyan pink green amber purple red', 'Choose a theme color'],
    ['Theme presets', 'style look skin'],
    ['Colors from wallpaper', 'colour material you dynamic automatic', 'Material You Dynamic Color'],
    ['Wallpaper', 'background picture backdrop', 'Select launcher wallpaper backdrop'],
    ['Use your own photo', 'custom wallpaper background picture image gallery', 'Or choose your own photo'],
    ['Wallpaper blur', 'background soft'],
    ['Wallpaper vignette', 'dark edges dim background', 'Vignette Overlay'],
    ['Daily wallpaper change', 'rotation every day background', 'Daily Rotation'],
    ['Live wallpaper', 'animated moving matrix grid constellations background', 'Or use a live wallpaper'],
  ]),
  ...group('layoutConfig', null, [
    ['Zoom', 'dpi scale bigger smaller everything size', 'Global DPI Scale'],
    ['Text size', 'font bigger smaller letters readable'],
    ['Home grid columns', 'icons per row layout', 'Custom Grid Columns'],
    ['Home grid rows', 'icons layout', 'Custom Grid Rows'],
    ['Home screen pages', 'number of pages'],
    ['Dynamic island', 'camera cutout notch pixel galaxy pill teardrop', 'Dynamic Island Camera Cutout Tuner'],
    ['Island width', 'camera notch wide', 'Island Width Scale'],
    ['Island height', 'camera notch tall', 'Island Height Scale'],
    ['Island position', 'camera notch top margin offset', 'Top Offset Margin'],
    ['Home icon size', 'bigger smaller apps', 'Home Icon Scale'],
    ['Drawer icon size', 'bigger smaller apps', 'Drawer Icon Scale'],
    ['Drawer text size', 'font app names', 'Drawer Text Scale'],
    ['Home text size', 'font app names labels', 'Home Text Scale'],
    ['Dock background', 'bottom bar blur solid gradient none', 'Dock Background Style'],
    ['Dock icons', 'bottom bar number columns', 'Dock Icon Columns'],
    ['Home icon position', 'center bottom anchored grid', 'Home Grid Positioning'],
    ['App drawer layout', 'grid mesh list categories view', 'Drawer Layout'],
  ]),
  ...group('appIcons', null, [
    ['Icon packs', 'play store theme whicons', 'Play Store Icon Packs'],
    ['Change one app icon', 'custom symbol image'],
    ['Add an icon pack file', 'zip import custom', 'Add an Icon Pack', 'Change one app icon'],
  ]),
  ...group('transitions', null, [
    ['Icon style', 'themed icons cyberpunk solid glyph look', 'Choose global icon style pack'],
    ['Match my gesture', 'animation swipe direction genie spring motion open close', 'Match My Gesture'],
    ['Screen change effect', 'animation slide fade zoom flip page motion', 'Select screen switch effect'],
    ['Animation style', 'easing smooth crisp spring motion', 'Choose effect easing speed-curve', 'Select screen switch effect'],
    ['Animation speed', 'duration faster slower motion', 'Transition Speed', 'Select screen switch effect'],
  ]),
  ...group('tweaks', null, [
    ['Card transparency', 'glass opacity see through panels', 'Card Glass Opacity'],
    ['Blur strength', 'glass frosted soft background dock search', 'Blur Strength'],
    ['Top bar and dock transparency', 'opacity notch island see through', 'Top Bar & Dock Opacity'],
    ['Dark glass theme', 'dark mode contrast black night'],
    ['Notification popups', 'banner notch alerts messages', 'Notch Notification Popups'],
    ['Notification dots', 'badges number unread app icons'],
    ['Vibration', 'haptic haptics touch buzz feedback', 'Haptic Vibration Feedback'],
    ['App names', 'labels under icons show hide', 'Show Application Labels'],
    ['24-hour clock', 'time format am pm', 'Use 24-Hour Clock'],
    ['Fullscreen', 'hide status bar notification panel', 'Hide Notification Panel'],
  ]),
  ...group('gestures', null, [
    ['Swipe up', 'gesture open drawer'],
    ['Swipe down', 'gesture notifications'],
    ['Swipe left', 'gesture'],
    ['Swipe right', 'gesture'],
    ['Double tap', 'gesture lock screen'],
    ['Long press on empty space', 'gesture hold', 'Long Press Empty'],
    ['Pinch in', 'gesture fingers'],
    ['Two-finger swipe up', 'gesture'],
    ['Two-finger swipe down', 'gesture'],
    ['Hold the dock for the assistant', 'gesture long press bottom bar', 'Dock Hold Assistant'],
  ]),
  ...group('appLock', null, [
    ['Locked apps', 'privacy fingerprint pin password protect enrolled unlock', 'Enrolled Apps'],
    ['App lock timeout', 'time screen off minutes again', 'Lock Timeout'],
  ]),
  ...group('backupRestore', null, [
    ['Automatic backup', 'daily weekly monthly folder schedule save'],
    ['Export a backup', 'save file password encrypt', 'Export Config'],
    ['Restore a backup', 'import file load', 'Import Config'],
    ['Reset all settings', 'factory reset defaults start over', 'Factory Reset'],
  ]),
  ...group('advanced', null, [
    ['Accessibility service', 'permission gestures screen capture'],
    ['Notification access', 'archive deleted messages media listener permission', 'Notification Archive & Media Listener'],
    ['Show over other apps', 'overlay permission floating', 'Overlay Permission'],
    ['Usage access', 'screen time statistics permission', 'Usage Statistics'],
    ['Developer debug', 'biometric usb adb', 'Biometric Developer Debug'],
    ['Crash logs', 'debug error report export clear', 'Crash & Debug Logs'],
  ]),
  ...group('powerSave', null, [
    ['Battery and performance', 'power save lag slow fast high medium low auto', 'Manual Mode Selection'],
  ]),
  ...group('factoryReset', null, [
    ['Reset apps', 'home empty hidden apps restore icons names', 'Empties Home'],
  ]),
  ...group('vaultLock', null, [
    ['Lock the vault now', 'private secure files', 'Lock Private Vault'],
    ['Vault auto-lock', 'timeout minutes session', 'Auto-Lock Timeout'],
  ]),
  ...group('about', null, [
    ['Version and build', 'about info number', 'Version'],
    ['Check for updates', 'upgrade new version download patch', 'Check for updates'],
    ['Daily update check', 'automatic once a day dot', 'Check once a day'],
    ['Feature tour', 'help guide tutorial replay', 'Replay Feature Tour'],
  ]),
]

const clean = (text) => String(text || '').toLowerCase().replace(/&/g, ' ').replace(/[^\p{L}\p{N}@]+/gu, ' ').trim()

function scoreWord(word, label, words, section) {
  const starts = (text) => ` ${text}`.includes(` ${word}`)
  if (starts(label)) return 4
  if (starts(words)) return 3
  if (word.length > 2 && label.includes(word)) return 2
  if (starts(section)) return 1
  return 0
}

export function searchSettings(query, { hiddenSections = [] } = {}) {
  const q = clean(query)
  if (!q) return []
  const parts = q.split(' ').map(p => (p.length > 3 ? p.replace(/s$/, '') : p))
  return SETTINGS
    .filter(s => !hiddenSections.includes(s.section))
    .map((setting, order) => {
      const label = clean(setting.label)
      const words = `${clean(setting.words)} ${clean(setting.find)}`
      const section = clean(SECTIONS[setting.section].title)
      const scores = parts.map(p => scoreWord(p, label, words, section))
      const bonus = label === q ? 8 : label.startsWith(q) ? 4 : 0
      return { setting, order, score: scores.includes(0) ? 0 : bonus + scores.reduce((a, b) => a + b, 0) / parts.length }
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(r => r.setting)
}
