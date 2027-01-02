import { launchSplitScreenPair, openSystemSettings } from '../components/LauncherPlugin'
import { useAppStore } from '../stores/appStore'
import { useAppsStore } from '../stores/appsStore'
import { NEEDS } from './actionOutcome'
import { findBestInstalledApp } from './aiAgentTextUtils'
import { askForPin, needsUnlock, openAppGuarded } from './lockedLaunch'

const LINKED_APPS = [
  ['whats\\s*app', 'WhatsApp', ['com.whatsapp', 'com.whatsapp.w4b']],
  ['you\\s*tube', 'YouTube', ['com.google.android.youtube']],
  ['spotify', 'Spotify', ['com.spotify.music']],
  ['play\\s*store', 'Play Store', ['com.android.vending']],
  ['amazon', 'Amazon', ['in.amazon.mShop.android.shopping', 'com.amazon.mShop.android.shopping']],
  ['flipkart', 'Flipkart', ['com.flipkart.android']],
  ['(?:google\\s+)?maps', 'Maps', ['com.google.android.apps.maps']],
  ['(?:chrome|google)', 'Chrome', ['com.android.chrome']],
  ['gmail', 'Gmail', ['com.google.android.gm']],
  ['telegram', 'Telegram', ['org.telegram.messenger']],
  ['swiggy', 'Swiggy', ['in.swiggy.android']],
  ['zomato', 'Zomato', ['com.application.zomato']],
  ['(?:twitter|x)', 'X', ['com.twitter.android']],
  ['uber', 'Uber', ['com.ubercab']],
  ['instagram', 'Instagram', ['com.instagram.android']],
].map(([word, label, packages]) => ({
  label,
  packages,
  re: new RegExp(`(?:^|\\b(?:open|launch|start|search|play|on|in|from|via|using|a|an)\\s+)${word}\\b`, 'i'),
}))

export const lockedMessage = (label) => `${label} is locked. Enter your PIN to open it.`

const installedApps = () => useAppsStore.getState().installedApps || []

const isLocked = (packageId) => needsUnlock(packageId, useAppStore.getState())

function reportLocked(report, label) {
  report.fail(lockedMessage(label), 'lock', `${label} is locked`)
  report.badges.at(-1).needsPin = true
}

export function stopAtLocked(report, packageId, label) {
  if (!isLocked(packageId)) return false
  askForPin({ packageId, label })
  reportLocked(report, label)
  return true
}

export function stopAtLinkedApp(report, label) {
  const app = LINKED_APPS.find((a) => a.label === label)
  return app.packages.some((pkg) => stopAtLocked(report, pkg, label))
}

export function stopAtLockedTask(report, command) {
  const linked = LINKED_APPS.filter((a) => a.re.test(command))
  if (/^(?:navigate|directions|get\s+directions|take\s+me)\b/i.test(command)) linked.push(LINKED_APPS.find((a) => a.label === 'Maps'))
  if (linked.some((a) => stopAtLinkedApp(report, a.label))) return true
  const named = command.match(/^open\s+([A-Za-z0-9\s]{2,24}?)\s+and\s+/i)
  const app = named && findBestInstalledApp(named[1], installedApps())
  return Boolean(app) && stopAtLocked(report, app.packageId, app.label)
}

export async function openApp(app, report, context) {
  const result = await openAppGuarded(app.packageId, app.label)
  if (result.locked) {
    reportLocked(report, app.label)
    return false
  }
  const opened = report.act(result, { done: `Launched app: ${app.label}.`, icon: 'launch', label: `Opened ${app.label}`, what: `open ${app.label}` })
  if (opened) {
    context.lastApp = { label: app.label, packageId: app.packageId }
    report.didLaunchExternalApp = true
  }
  return opened
}

const readPairs = () => {
  try { return JSON.parse(localStorage.getItem('iris_split_app_pairs') || '{}') || {} } catch { return {} }
}

async function openPair(first, second, done, report) {
  if ([first, second].some((a) => stopAtLocked(report, a.packageId, a.label))) return
  const opened = report.act(await launchSplitScreenPair(first.packageId, second.packageId), {
    done, icon: 'vertical_split', label: `${first.label} | ${second.label}`, what: `open ${first.label} and ${second.label} in split screen`, needs: NEEDS.accessibility,
  })
  if (opened) report.didLaunchExternalApp = true
}

export async function runSplitScreenStep({ text, lower }, report) {
  const savePair = text.match(/^(?:save|create)\s+([a-z0-9\s.+_-]+?)\s+(?:and|with)\s+([a-z0-9\s.+_-]+?)\s+as\s+([a-z0-9\s_-]+?)(?:\s+pair|\s+split\s*screen)?$/i)
  const openPairMatch = lower.match(/^(?:open|launch|start)\s+([a-z0-9\s_-]+?)\s+pair$/)
  const split = text.match(/^(?:open|launch|start|run)\s+([a-z0-9\s.+_-]+?)\s+(?:and|with)\s+([a-z0-9\s.+_-]+?)\s+(?:in\s+split\s*screen|side\s+by\s+side|together)$/i)
    || text.match(/^split\s*screen\s+([a-z0-9\s.+_-]+?)\s+(?:and|with)\s+([a-z0-9\s.+_-]+?)$/i)

  if (openPairMatch) {
    const pair = readPairs()[openPairMatch[1].trim()]
    if (!pair?.firstPackage || !pair?.secondPackage) return false
    await openPair(
      { packageId: pair.firstPackage, label: pair.firstLabel },
      { packageId: pair.secondPackage, label: pair.secondLabel },
      `Launched "${openPairMatch[1].trim()}" in Split Screen: ${pair.firstLabel} + ${pair.secondLabel}.`, report)
    return true
  }

  const names = savePair || split
  if (!names) return false
  const [first, second] = [names[1], names[2]].map((n) => findBestInstalledApp(n.trim(), installedApps()))
  if (!first || !second) {
    report.fail(`Could not find an installed app named "${(first ? names[2] : names[1]).trim()}".`, 'vertical_split', 'App not found')
    return true
  }
  if (split) {
    await openPair(first, second, `Launched ${first.label} and ${second.label} in Split Screen.`, report)
    return true
  }
  const name = savePair[3].trim().toLowerCase()
  try {
    localStorage.setItem('iris_split_app_pairs', JSON.stringify({
      ...readPairs(),
      [name]: { name, firstPackage: first.packageId, firstLabel: first.label, secondPackage: second.packageId, secondLabel: second.label },
    }))
    report.note(`Saved split-screen app pair "${name}": ${first.label} + ${second.label}.`, 'vertical_split', `Saved Pair: ${name}`, { status: 'done' })
  } catch {
    report.fail(`Could not save the app pair "${name}". Try again.`, 'vertical_split', 'Failed: save pair')
  }
  return true
}

const openLink = (url, report, [done, icon, label]) => {
  window.open(url, '_system')
  report.note(done, icon, label)
  report.didLaunchExternalApp = true
}

export function runWebLinkStep({ text }, report) {
  const youtube = text.match(/^(?:search\s+youtube\s+for|play\s+(.+?)\s+on\s+youtube|youtube\s+search)\s*(.*)$/i)
  const spotify = text.match(/^(?:play\s+(.+?)\s+on\s+spotify|search\s+spotify\s+for\s+(.+))$/i)
  const amazon = text.match(/^(?:search\s+amazon\s+for|find\s+(.+?)\s+on\s+amazon|buy\s+(.+?)\s+on\s+amazon)\s*(.*)$/i)
  const maps = text.match(/^(?:navigate\s+to|(?:get\s+)?directions\s+to|take\s+me\s+to|find\s+on\s+maps|map\s+of)\s+(.+)$/i)
  const match = youtube || spotify || amazon || maps
  const query = match && match.slice(1).find((part) => part?.trim())?.trim()
  if (!query) return false
  const q = encodeURIComponent(query)
  const [app, url, words] = youtube
    ? ['YouTube', `https://www.youtube.com/results?search_query=${q}`, [`Searched YouTube for "${query}".`, 'smart_display', `YouTube: ${query.slice(0, 18)}`]]
    : spotify
      ? ['Spotify', `https://open.spotify.com/search/${q}`, [`Opened Spotify search for "${query}".`, 'music_note', `Spotify: ${query.slice(0, 16)}`]]
      : amazon
        ? ['Amazon', `https://www.amazon.com/s?k=${q}`, [`Searched Amazon for "${query}".`, 'shopping_bag', `Amazon: ${query.slice(0, 16)}`]]
        : ['Maps', `https://www.google.com/maps/search/?api=1&query=${q}`, [`Opened Maps navigation for "${query}".`, 'map', `Maps: ${query.slice(0, 18)}`]]
  if (!stopAtLinkedApp(report, app)) openLink(url, report, words)
  return true
}

const PAGES = {
  'settings': 'settings',
  'iris settings': 'settings',
  'launcher settings': 'settings',
  'widgets': 'widgets',
  'widget dashboard': 'widgets',
  'iris tools': 'iris_tools',
  'cyber tools': 'iris_tools',
  'security tools': 'iris_tools',
  'drawer': 'drawer',
  'app drawer': 'drawer',
  'all apps': 'drawer',
  'home': 'home',
  'home screen': 'home',
  'assistant': 'assistant',
  'iris ai': 'assistant',
}

const SETTINGS = {
  'wifi': 'wifi',
  'wi-fi': 'wifi',
  'wifi settings': 'wifi',
  'wi-fi settings': 'wifi',
  'internet panel': 'wifi_panel',
  'bluetooth': 'bluetooth',
  'bluetooth settings': 'bluetooth',
  'display': 'display',
  'display settings': 'display',
  'refresh rate': 'refresh_rate',
  'refresh rate settings': 'refresh_rate',
  '120hz': 'refresh_rate',
  'eye comfort': 'eye_comfort',
  'dark mode settings': 'dark_mode',
  'battery': 'battery',
  'battery settings': 'battery',
  'battery saver': 'battery_saver',
  'power saving': 'battery_saver',
  'auto start': 'autostart',
  'autostart': 'autostart',
  'background apps': 'autostart',
  'sound': 'sound',
  'sound settings': 'sound',
  'volume panel': 'volume_panel',
  'accessibility': 'accessibility',
  'accessibility settings': 'accessibility',
  'hotspot': 'hotspot',
  'hotspot settings': 'hotspot',
  'mobile hotspot': 'hotspot',
  'tethering': 'hotspot',
  'airplane mode': 'airplane',
  'location': 'location',
  'location settings': 'location',
  'gps': 'location',
  'nfc': 'nfc',
  'nfc settings': 'nfc',
  'storage': 'storage',
  'storage settings': 'storage',
  'data usage': 'data_usage',
  'cast': 'connected_devices',
  'cast settings': 'connected_devices',
  'connected devices': 'connected_devices',
  'developer options': 'developer',
  'developer settings': 'developer',
  'security settings': 'security',
  'system settings': 'settings',
  'android settings': 'settings',
  'phone settings': 'settings',
}

export async function runOpenStep({ lower }, report, context) {
  const match = lower.match(/^(?:open(?:\s+up)?|launch|start|run|go\s+to)\s+(?:the\s+)?(?:app\s+)?([\p{L}\p{M}\p{N}\s.+_'’&-]{1,35}?)(?:\s+app|\s+please)?$/u)
  if (!match) return false
  const target = match[1].trim()
  if (PAGES[target]) {
    useAppStore.getState().setActivePage(PAGES[target])
    report.note(`Navigated to IRIS ${target}.`, 'open_in_new', `Opened ${target}`)
  } else if (SETTINGS[target]) {
    const name = SETTINGS[target]
    const opened = report.act(await openSystemSettings(name), { done: `Opened Android ${name} settings.`, icon: 'settings', label: `Settings: ${name}`, what: `open the ${target} settings` })
    if (opened) report.didLaunchExternalApp = true
  } else {
    const app = findBestInstalledApp(target, installedApps())
    if (app) await openApp(app, report, context)
    else report.fail(`Could not find an installed app named "${target}".`, 'error_outline', `Not found: ${target}`)
  }
  return true
}
