import {
  callNative, clickScreenElement, dispatchMediaKey, executeShellCommand, expandNotificationPanel, getSystemInfo,
  injectTextToActiveInput, openSystemSettings, optimizeMemory, performAccessibilityAction, setAlarm, setAudioVolume,
  setBrightness, setFlashlight, setSoundMode, setTimer, setVolumeLevel, toggleDND, toggleFlashlight, toggleFloatingCopilot,
  toggleQuickSetting,
} from '../components/LauncherPlugin'
import { useAppStore } from '../stores/appStore'
import { useAppsStore } from '../stores/appsStore'
import { NEEDS, outcomeOf } from './actionOutcome'
import { deviceLevels } from './agentContext'
import { openApp } from './agentLaunch'
import { copyText } from './agentLookups'
import { parseAlarmTime } from './aiAgentTextUtils'

const isDone = (result) => outcomeOf(result).status === 'done'

async function brightnessTo(level) {
  const result = await setBrightness(level)
  if (isDone(result)) deviceLevels.lastBrightness = level
  return result
}

async function volumeTo(level) {
  const result = await setVolumeLevel(level, 'music')
  if (isDone(result)) deviceLevels.lastVolume = level
  return result
}

const dndPart = (result, on) => ({ result, did: `${on ? 'enabled' : 'disabled'} Do Not Disturb`, what: `turn ${on ? 'on' : 'off'} Do Not Disturb`, needs: NEEDS.dnd, icon: on ? 'do_not_disturb_on' : 'do_not_disturb_off', label: on ? 'DND On' : 'DND Off' })
const mutePart = (result) => ({ result, did: 'muted the ringer', what: 'mute the ringer', needs: NEEDS.dnd, icon: 'volume_off', label: 'Muted' })
const brightPart = (result, level, icon, label) => ({ result, did: `set brightness to ${level}%`, what: `set brightness to ${level}%`, needs: NEEDS.brightness, icon, label })
const ramPart = (result, label) => ({ result, did: 'closed background apps', what: 'close background apps', icon: 'memory', label })

export async function runRoutineStep({ lower }, report, context) {
  if (/^(?:good\s+morning|morning\s+routine|start\s+my\s+day|morning\s+briefing)$/.test(lower)) {
    const dnd = await toggleDND(false)
    const bright = await brightnessTo(70)
    const info = await getSystemInfo()
    let pending = 0
    try { pending = JSON.parse(localStorage.getItem('iris_day_tasks') || '[]').filter((t) => !t.completed && !t.done).length } catch {}
    const status = `Battery is at ${info?.batteryLevel ?? '--'}%, and you have ${pending} pending tasks today.`
    report.routine('Good Morning Routine', `Executed Good Morning Routine: Disabled Do Not Disturb, set brightness to 70%. ${status}`, [
      dndPart(dnd, false),
      brightPart(bright, 70, 'light_mode', 'Brightness 70%'),
    ])
    if (!isDone(dnd) || !isDone(bright)) report.logs.push(status)
    report.badges.push({ icon: 'battery_charging_full', label: `Battery ${info?.batteryLevel ?? '--'}%`, ok: Boolean(info) })
    return true
  }
  if (/^(?:focus\s+mode|(?:start\s+)?(?:work|study)\s+mode|deep\s+focus)$/.test(lower)) {
    const dnd = await toggleDND(true)
    const mute = await setSoundMode('mute')
    const mem = await optimizeMemory()
    const timer = await setTimer(25 * 60, 'IRIS Focus Session')
    report.routine('Focus Mode', `Activated Focus Mode: Enabled Do Not Disturb, muted ringer, freed ${mem?.freedMb || 0}MB RAM, and started a 25-minute focus timer.`, [
      dndPart(dnd, true), mutePart(mute), ramPart(mem, 'RAM Boosted'),
      { result: timer, did: 'started a 25-minute timer', what: 'start the 25-minute timer', icon: 'timer', label: '25m Timer' },
    ])
    return true
  }
  if (/^(?:good\s*night|sleep\s+mode|bedtime\s+mode|night\s+routine)$/.test(lower)) {
    const light = await setFlashlight(false)
    const bright = await brightnessTo(10)
    const dnd = await toggleDND(true)
    const mute = await setSoundMode('mute')
    report.routine('Goodnight Routine', 'Activated Goodnight Routine: Turned off flashlight, dimmed screen to 10%, enabled Do Not Disturb, and silenced ringer.', [
      { result: light, did: 'turned off the flashlight', what: 'turn off the flashlight', icon: 'flashlight_off', label: 'Flashlight OFF' },
      brightPart(bright, 10, 'brightness_low', 'Dimmed 10%'), dndPart(dnd, true), mutePart(mute),
    ])
    return true
  }
  if (/^(?:driving\s+mode|car\s+mode|start\s+driving)$/.test(lower)) {
    const bright = await brightnessTo(85)
    const volume = await volumeTo(80)
    report.routine('Driving Mode', 'Activated Driving Mode: Brightness 85%, Volume 80%.', [
      brightPart(bright, 85, 'directions_car', 'Driving Mode'),
      { result: volume, did: 'set volume to 80%', what: 'set volume to 80%', icon: 'volume_up', label: 'Volume 80%' },
    ])
    const maps = (useAppsStore.getState().installedApps || []).find((a) => /maps|waze|navigation/i.test(a.label || '') || /com\.google\.android\.apps\.maps/i.test(a.packageId || ''))
    if (maps) await openApp(maps, report, context)
    return true
  }
  if (/^(?:my\s+eyes\s+hurt|(?:(?:the|my)\s+)?screen\s+is\s+too\s+bright|(?:(?:turn\s+on|enable)\s+)?eye\s+comfort|night\s+shield|protect\s+my\s+eyes)$/.test(lower)) {
    report.act(await brightnessTo(22), { done: 'Eye Comfort Activated: Dimmed screen brightness to 22% to reduce eye strain.', icon: 'visibility', label: 'Eye Comfort 22%', what: 'dim the screen', needs: NEEDS.brightness })
    return true
  }
  if (/^(?:my\s+battery\s+is\s+(?:dying|low|draining)|save\s+(?:my\s+)?battery|low\s+battery\s+mode|emergency\s+battery)$/.test(lower)) {
    const bright = await brightnessTo(18)
    const mem = await optimizeMemory()
    let saver = true
    try { localStorage.setItem('iris_power_save_mode', 'LOW') } catch { saver = false }
    const info = await getSystemInfo()
    report.routine('Battery Rescue', `Battery Rescue Activated: Dimmed screen to 18%, swept background apps (+${mem?.freedMb || 0}MB freed), enabled Low Power Save tier. Current battery is ${info?.batteryLevel ?? '--'}% (${info?.batteryTemp ?? '--'}°C).`, [
      { result: saver, did: 'turned on the IRIS power save level', what: 'turn on the IRIS power save level', icon: 'battery_saver', label: 'Battery Saver ON' },
      brightPart(bright, 18, 'brightness_low', 'Dimmed 18%'), ramPart(mem, `+${mem?.freedMb || 0}MB Freed`),
    ])
    return true
  }
  if (/^(?:my\s+phone\s+is\s+(?:slow|lagging|freezing|hot)|speed\s+up\s+(?:my\s+)?phone|fix\s+lag)$/.test(lower)) {
    const mem = await optimizeMemory()
    const info = await getSystemInfo()
    report.act(mem, { done: `System Accelerated: Swept background processes (+${mem?.freedMb || 0}MB RAM reclaimed). Free RAM is now ${info?.memAvail ?? '--'}MB and device temperature is ${info?.batteryTemp ?? '--'}°C.`, icon: 'speed', label: 'Phone Accelerated', what: 'close background apps' })
    return true
  }
  return false
}

const GESTURES = [
  [/^(?:go\s+back|navigate\s+back|back)$/, 'back', 'Navigated back.', 'arrow_back', 'Back', 'go back'],
  [/^(?:(?:show|open)\s+)?(?:recent\s+apps|recents|app\s+switcher)$/, 'recents', 'Opened Recent Apps switcher.', 'layers', 'Recent Apps', 'open recent apps'],
  [/^(?:keep\s+scrolling(?:\s+down)?|(?:start\s+)?auto\s*scroll(?:\s+down)?|start\s+scrolling(?:\s+down)?|continuous\s+scroll)$/, 'auto_scroll_down', 'Started hands-free continuous downward scroll. Say "Stop scrolling" anytime.', 'swipe_down', 'Auto-Scroll ON', 'start scrolling'],
  [/^(?:keep\s+scrolling\s+up|(?:start\s+)?auto\s*scroll\s+up|start\s+scrolling\s+up)$/, 'auto_scroll_up', 'Started hands-free continuous upward scroll.', 'swipe_up', 'Auto-Scroll Up', 'start scrolling up'],
  [/^(?:scroll\s+faster|faster\s+scroll|speed\s+up\s+scroll)$/, 'auto_scroll_fast', 'Increased auto-scroll speed.', 'fast_forward', 'Scroll Faster', 'scroll faster'],
  [/^(?:scroll\s+slower|slower\s+scroll|slow\s+down\s+scroll)$/, 'auto_scroll_slow', 'Reduced auto-scroll speed.', 'slow_motion_video', 'Scroll Slower', 'scroll slower'],
  [/^(?:stop\s+scrolling|pause\s+scrolling|stop\s+auto\s*scroll)$/, 'stop_scroll', 'Stopped hands-free continuous scrolling.', 'pan_tool', 'Scroll Stopped', 'stop scrolling'],
  [/^(?:scroll\s+down|swipe\s+down|page\s+down)$/, 'scroll_down', 'Scrolled screen down.', 'arrow_downward', 'Scrolled Down', 'scroll down'],
  [/^(?:scroll\s+up|swipe\s+up|page\s+up)$/, 'scroll_up', 'Scrolled screen up.', 'arrow_upward', 'Scrolled Up', 'scroll up'],
  [/^(?:open\s+)?(?:quick\s+settings|control\s+center)$/, 'quick_settings', 'Opened Android Quick Settings.', 'tune', 'Quick Settings', 'open Quick Settings'],
  [/^(?:open\s+)?power\s+(?:menu|dialog)$/, 'power_dialog', 'Opened Android Power Menu.', 'power_settings_new', 'Power Menu', 'open the power menu'],
  [/^(?:split\s+screen|toggle\s+split\s+screen|multi\s+window)$/, 'split_screen', 'Toggled Split Screen mode.', 'vertical_split', 'Split Screen', 'switch to split screen'],
  [/^lock\s+(?:the\s+|my\s+)?(?:screen|phone|device)$/, 'lock_screen', 'Locked device screen.', 'lock', 'Screen Locked', 'lock the screen'],
  [/^(?:(?:take|capture|grab|get)\s+(?:a\s+|the\s+)?(?:screen\s*shot|screen)(?:\s+of\s+(?:this|my\s+screen|the\s+screen|this\s+(?:screen|page)))?|screen\s*shot)$/, 'screenshot', 'Captured device screenshot.', 'screenshot', 'Screenshot Saved', 'take a screenshot'],
]

export async function runGestureStep({ text, lower }, report) {
  const gesture = GESTURES.find(([re]) => re.test(lower))
  if (gesture) {
    const [, action, done, icon, label, what] = gesture
    report.act(await performAccessibilityAction(action), { done, icon, label, what, needs: NEEDS.accessibility })
    return true
  }
  if (/^(?:go\s+home|navigate\s+home|go\s+to\s+home\s*screen|close\s+it|close\s+(?:the\s+)?app|minimize\s+(?:it|app|the\s+app))$/.test(lower)) {
    const result = await performAccessibilityAction('home')
    const isIrisOpen = typeof document !== 'undefined' && document.visibilityState === 'visible'
    useAppStore.getState().setActivePage('home')
    report.act(isIrisOpen || result, { done: 'Returned to Home screen.', icon: 'home', label: 'Home Screen', what: 'go to the Home screen', needs: NEEDS.accessibility })
    return true
  }
  if (/^(?:(?:expand|pull\s+down)\s+(?:the\s+|my\s+)?notifications|open\s+(?:the\s+)?notification\s+(?:panel|shade)|show\s+notification\s+bar)$/.test(lower)) {
    report.act(await expandNotificationPanel(), { done: 'Expanded Android notification shade.', icon: 'notifications', label: 'Notification Shade', what: 'open the notification shade' })
    return true
  }

  const tap = text.match(/^(?:tap|click|press|select)\s+(?:on\s+)?(?:the\s+)?["']?([\p{L}\p{M}\p{N}\s._\-+&/]{2,36}?)["']?(?:\s+button|\s+icon|\s+link)?[.?]?$/iu)
  if (tap) {
    const target = tap[1].trim()
    const result = await clickScreenElement(target)
    if (!outcomeOf(result).error && outcomeOf(result).status === 'failed') {
      report.fail(`Could not find "${target}" on the screen, so nothing was tapped.`, 'touch_app', `Not on screen: ${target.slice(0, 18)}`)
    } else {
      report.act(result, { done: `Tapped "${result.matchedText || target}" on screen.`, icon: 'touch_app', label: `Tapped "${(result.matchedText || target).slice(0, 18)}"`, what: `tap "${target}"`, needs: NEEDS.accessibility })
    }
    return true
  }
  return false
}

export async function typeText(content, report, { done, icon, label }) {
  const copied = await copyText(content)
  const result = await injectTextToActiveInput(content)
  if (result?.injected) report.note(`${done} active input field: "${content}".`, icon, label, { status: 'done' })
  else if (copied) report.note(`No text field took the text, so I copied it to the clipboard ready to paste: "${content}".`, 'content_copy', 'Copied, not typed')
  else report.fail(`Could not type the text. ${outcomeOf(result).status === 'permission' ? NEEDS.accessibility : 'Tap a text field first, then ask again.'}`, icon, 'Failed: type text', outcomeOf(result).status === 'permission' ? 'permission' : 'failed')
}

const TILES = [
  [/rotat/, 'rotation'], [/gps|location/, 'location'], [/battery|power/, 'battery_saver'], [/dark/, 'dark_mode'],
  [/eye|night/, 'eye_comfort'], [/wi-?fi/, 'wifi'], [/airplane|flight/, 'airplane'],
]

async function toggleTile(name, fallback, report) {
  const tile = TILES.find(([re]) => re.test(name))?.[1] || name.replace(/\s+/g, '_')
  const result = await toggleQuickSetting(tile)
  if (isDone(result)) {
    report.note(`Toggled ${result.matchedTile || name} in Quick Settings.`, 'tune', `Toggled ${result.matchedTile || name}`, { status: 'done' })
    return
  }
  const opened = report.act(await openSystemSettings(fallback || (tile === 'wifi' ? 'wifi_panel' : tile)), {
    done: `Could not switch ${name} directly, so I opened its settings. Change it there.`, icon: 'settings', label: `${name} Settings`, what: `switch ${name} or open its settings`,
  })
  if (opened) report.didLaunchExternalApp = true
}

async function setRinger(mode, report) {
  const [name, icon, label] = { mute: ['Silent', 'volume_off', 'Silent Mode'], vibrate: ['Vibrate', 'vibration', 'Vibrate Mode'], normal: ['Normal', 'notifications_active', 'Normal Ringer'] }[mode]
  report.act(await setSoundMode(mode), { done: `Ringer set to ${name}.`, icon, label, what: `set the ringer to ${name.toLowerCase()}`, needs: NEEDS.dnd })
}

async function stepVolume(direction, report, done) {
  report.act(await setAudioVolume(direction), { done, icon: `volume_${direction}`, label: `Volume ${direction === 'up' ? 'Up' : 'Down'}`, what: `turn the volume ${direction}` })
}

async function stepBrightness(level, report, done, icon, canUndo = true) {
  const prev = deviceLevels.lastBrightness || 50
  report.act(await brightnessTo(level), { done, icon, label: `Brightness ${level}%${canUndo ? ' ↺' : ''}`, what: 'change the brightness', needs: NEEDS.brightness, undo: canUndo ? { type: 'brightness', prev } : undefined })
}

async function setLight(on, report) {
  report.act(await setFlashlight(on), { done: `Flashlight turned ${on ? 'ON' : 'OFF'}.`, icon: on ? 'flashlight_on' : 'flashlight_off', label: `Flashlight ${on ? 'ON' : 'OFF'} ↺`, what: `turn ${on ? 'on' : 'off'} the flashlight`, undo: { type: 'flashlight', prev: !on } })
}

const LIGHT = '(?:flash\\s*light|torch)'
const LIGHT_ON = new RegExp(`^(?:(?:turn|switch)\\s+on|enable|activate)\\s+(?:(?:[\\w']+\\s+){0,3}${LIGHT}|(?:the\\s+|my\\s+)?light)$|^(?:turn|switch)\\s+(?:the\\s+|my\\s+)?${LIGHT}\\s+on$|^${LIGHT}\\s+on$`)
const LIGHT_OFF = new RegExp(`^(?:(?:turn|switch)\\s+off|disable|deactivate)\\s+(?:(?:[\\w']+\\s+){0,3}${LIGHT}|(?:the\\s+|my\\s+)?light)$|^(?:turn|switch)\\s+(?:the\\s+|my\\s+)?${LIGHT}\\s+off$|^${LIGHT}\\s+off$`)
const LIGHT_TOGGLE = new RegExp(`^(?:toggle|switch)\\s+(?:the\\s+|my\\s+)?${LIGHT}$`)
const DND = '(?:do\\s+not\\s+disturb|dnd)(?:\\s+mode)?'
const DND_ON = new RegExp(`^(?:(?:turn|switch)\\s+on|enable|activate)\\s+(?:the\\s+|my\\s+)?${DND}$|^(?:turn|switch|set|put)\\s+${DND}\\s+on$|^${DND}\\s+on$`)
const DND_OFF = new RegExp(`^(?:(?:turn|switch)\\s+off|disable|deactivate)\\s+(?:the\\s+|my\\s+)?${DND}$|^(?:turn|switch|set|put)\\s+${DND}\\s+off$|^${DND}\\s+off$`)
const TILE_RE = /^(?:turn\s+on|turn\s+off|enable|disable|toggle|switch\s+on|switch\s+off)\s+(?:the\s+|my\s+)?(?:mobile\s+)?(hotspot|auto\s*rotate|screen\s+rotation|rotation|location|gps|battery\s+saver|power\s+saving|dark\s+mode|dark\s+theme|eye\s+comfort|night\s+light|nfc|wi-?fi|bluetooth|(?:airplane|flight)\s+mode)$/

export async function runDeviceStep({ text, lower }, report) {
  const tile = lower.match(TILE_RE)
  if (tile) { await toggleTile(tile[1], '', report); return true }
  if (/^(?:my\s+screen\s+keeps\s+rotating|stop\s+screen\s+rotation|lock\s+(?:the\s+|my\s+)?rotation|auto\s*rotate)$/.test(lower)) {
    await toggleTile('rotation', 'display', report)
    return true
  }

  if (LIGHT_ON.test(lower)) { await setLight(true, report); return true }
  if (LIGHT_OFF.test(lower)) { await setLight(false, report); return true }
  if (LIGHT_TOGGLE.test(lower)) {
    const res = await toggleFlashlight()
    const state = res?.status ? 'ON' : 'OFF'
    report.act(res, { done: `Flashlight toggled (${state}).`, icon: 'flashlight_on', label: `Flashlight ${state} ↺`, what: 'switch the flashlight', undo: { type: 'flashlight', prev: !res?.status } })
    return true
  }

  if (/^(?:make\s+it\s+brighter|brighter|more\s+brightness|increase\s+it)$/.test(lower)) {
    const next = Math.min(100, (deviceLevels.lastBrightness || 50) + 25)
    await stepBrightness(next, report, `Increased screen brightness to ${next}%.`, 'light_mode', false)
    return true
  }
  if (/^(?:make\s+it\s+(?:dimmer|darker)|dimmer|darker|less\s+brightness|dim\s+it)$/.test(lower)) {
    const next = Math.max(10, (deviceLevels.lastBrightness || 50) - 25)
    await stepBrightness(next, report, `Dimmed screen brightness to ${next}%.`, 'brightness_low', false)
    return true
  }
  const bright = lower.match(/^(?:(?:set|turn|put|increase|decrease|raise|lower|reduce|dim)\s+(?:the\s+|my\s+)?(?:screen\s+)?)?brightness\s+(?:up\s+|down\s+)?(?:to\s+|at\s+)?(\d{1,3})\s*(?:%|percent)?$/)
  if (bright) {
    const level = Math.max(1, Math.min(100, parseInt(bright[1], 10)))
    await stepBrightness(level, report, `Set screen brightness to ${level}%.`, 'light_mode')
    return true
  }
  if (/^(?:brightness\s+up|(?:increase|raise|turn\s+up)\s+(?:the\s+|my\s+)?(?:screen\s+)?brightness)$/.test(lower)) {
    await stepBrightness(85, report, 'Set screen brightness to 85%.', 'light_mode')
    return true
  }
  if (/^(?:brightness\s+down|(?:decrease|lower|reduce|turn\s+down)\s+(?:the\s+|my\s+)?(?:screen\s+)?brightness|dim\s+(?:the\s+|my\s+)?screen)$/.test(lower)) {
    await stepBrightness(20, report, 'Dimmed screen brightness to 20%.', 'brightness_low')
    return true
  }

  const volume = lower.match(/^(?:(?:set|turn|put|increase|decrease|raise|lower|reduce)\s+(?:up\s+|down\s+)?(?:the\s+|my\s+)?(?:media\s+|music\s+)?)?volume\s+(?:up\s+|down\s+)?(?:to\s+|at\s+)?(\d{1,3})\s*(?:%|percent)?$/)
  if (volume) {
    const prev = deviceLevels.lastVolume || 50
    const level = Math.max(0, Math.min(100, parseInt(volume[1], 10)))
    report.act(await volumeTo(level), { done: `Set volume to ${level}%.`, icon: 'volume_up', label: `Volume ${level}% ↺`, what: 'change the volume', undo: { type: 'volume', prev } })
    return true
  }
  if (/^(?:volume\s+up(?:\s+more)?|(?:turn\s+up|increase|raise)\s+(?:the\s+|my\s+)?volume|turn\s+(?:the\s+|my\s+)?volume\s+up|louder|make\s+it\s+louder|turn\s+it\s+up)$/.test(lower)) {
    await stepVolume('up', report, 'Increased device volume.')
    return true
  }
  if (/^(?:volume\s+down(?:\s+more)?|(?:turn\s+down|decrease|lower|reduce)\s+(?:the\s+|my\s+)?volume|turn\s+(?:the\s+|my\s+)?volume\s+down|quieter|softer|make\s+it\s+quieter|turn\s+it\s+down|lower\s+it)$/.test(lower)) {
    await stepVolume('down', report, 'Decreased device volume.')
    return true
  }

  const media = /^(?:(?:play|resume|pause|stop|toggle)\s+(?:the\s+|my\s+|some\s+)?(?:music|song|track|audio|media|playback))$/.test(lower)
    ? ['play_pause', 'Toggled media Play/Pause.', 'play_pause', 'Media Play/Pause']
    : /^(?:next|skip)\s+(?:the\s+|this\s+)?(?:song|track)$/.test(lower) || /^(?:play|skip\s+to)\s+(?:the\s+)?next\s+(?:song|track)$/.test(lower)
      ? ['next', 'Skipped to next track.', 'skip_next', 'Next Track']
      : /^(?:play\s+(?:the\s+)?)?(?:previous|last)\s+(?:song|track)$/.test(lower)
        ? ['previous', 'Returned to previous track.', 'skip_previous', 'Previous Track'] : null
  if (media) {
    report.act(await dispatchMediaKey(media[0]), { done: media[1], icon: media[2], label: media[3], what: 'control the music' })
    return true
  }

  if (DND_ON.test(lower) || DND_OFF.test(lower)) {
    const on = DND_ON.test(lower)
    report.act(await toggleDND(on), { done: `${on ? 'Enabled' : 'Disabled'} Do Not Disturb.`, icon: on ? 'do_not_disturb_on' : 'do_not_disturb_off', label: `DND ${on ? 'Enabled' : 'Disabled'} ↺`, what: `turn ${on ? 'on' : 'off'} Do Not Disturb`, needs: NEEDS.dnd, undo: { type: 'dnd', prev: !on } })
    return true
  }
  if (/^(?:cycle|toggle|switch)\s+(?:the\s+|my\s+)?ringer(?:\s+mode)?$/.test(lower)) {
    const res = await callNative('cycleRingerMode')
    const mode = String(res.mode || '').toUpperCase()
    report.act(res, { done: `Cycled ringer mode to ${mode}.`, icon: 'volume_up', label: `Ringer: ${mode}`, what: 'change the ringer mode', needs: NEEDS.dnd })
    return true
  }
  if (/^(?:set|put|switch|turn)\b/.test(lower)) {
    const ringer = /\b(?:silent|mute)(?:\s+mode)?(?:\s+on)?$/.test(lower) ? 'mute' : /\b(?:vibrate|vibration)(?:\s+mode)?(?:\s+on)?$/.test(lower) ? 'vibrate' : /\b(?:ringer|sound)\s+(?:mode\s+)?(?:to\s+)?(?:on|normal)$/.test(lower) ? 'normal' : ''
    if (ringer) { await setRinger(ringer, report); return true }
  }
  if (/^(?:mute|silence)\s+(?:the\s+|my\s+)?(?:phone|ringer)$/.test(lower)) { await setRinger('mute', report); return true }
  if (/^unmute\s+(?:the\s+|my\s+)?(?:phone|ringer)$/.test(lower)) { await setRinger('normal', report); return true }
  if (/^(?:mute|unmute)(?:\s+(?:the\s+|my\s+)?(?:volume|audio|music|media|sound|it))?$/.test(lower)) {
    const mute = lower.startsWith('mute')
    report.act(await setAudioVolume(mute ? 'mute' : 'unmute'), { done: mute ? 'Muted audio.' : 'Unmuted audio.', icon: mute ? 'volume_off' : 'volume_up', label: mute ? 'Muted' : 'Unmuted', what: mute ? 'mute the audio' : 'unmute the audio' })
    return true
  }

  const alarm = text.match(/^(?:(?:set\s+)?(?:an?\s+|the\s+|my\s+)?alarm(?:\s+(?:for|at|to))?|wake\s+me\s+up\s+(?:at|for))\s+([0-9:]{1,5}(?:\s*(?:am|pm|a\.m\.?|p\.m\.?|in\s+the\s+morning|at\s+night|in\s+the\s+evening))?)/i)
  if (alarm) {
    const parsed = parseAlarmTime(alarm[1])
    if (!parsed) {
      report.fail(`No alarm was set. "${alarm[1].trim()}" is not a time I understand.`, 'alarm', 'Alarm not set')
      return true
    }
    const time = `${parsed.hour % 12 || 12}:${String(parsed.min).padStart(2, '0')} ${parsed.hour >= 12 ? 'PM' : 'AM'}`
    report.act(await setAlarm(parsed.hour, parsed.min, 'IRIS AI Alarm'), { done: `Set alarm for ${time}.`, icon: 'alarm', label: `Alarm ${time}`, what: `set the alarm for ${time}` })
    return true
  }
  const timer = text.match(/^(?:(?:set|start)\s+)?(?:an?\s+)?timer(?:\s+for)?\s+(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/i)
  if (timer) {
    const val = parseInt(timer[1], 10)
    const unit = timer[2].toLowerCase()
    const secs = unit.startsWith('m') ? val * 60 : unit.startsWith('h') ? val * 3600 : val
    const started = report.act(await setTimer(secs, 'IRIS Timer'), { done: `Started timer for ${val} ${unit}.`, icon: 'timer', label: `Timer ${val} ${unit}`, what: `start the ${val} ${unit} timer` })
    if (started) try {
      window.dispatchEvent(new CustomEvent('iris-now-bar-timer', { detail: { label: `Timer ${val} ${unit}`, endsAt: Date.now() + secs * 1000 } }))
    } catch {}
    return true
  }

  if (/^(?:boost|clear|free\s+up|optimize|clean|speed\s+up)\s+(?:the\s+|my\s+)?(?:ram|memory|phone)$/.test(lower)) {
    const res = await optimizeMemory()
    const freed = res?.freedMb > 0
    report.act(res, {
      done: freed ? `Memory Boost reclaimed +${res.freedMb} MB RAM (${res.killedPackages || 0} background apps swept).` : 'Background apps were asked to close. No extra free memory was measured.',
      icon: 'memory', label: freed ? `+${res.freedMb}MB Freed` : 'RAM Optimized', what: 'close background apps',
    })
    return true
  }

  const copilot = lower.match(/^(enable|turn\s+on|activate|start|disable|turn\s+off|deactivate|stop)\s+(?:the\s+)?(?:floating\s+)?copilot$/)
  if (copilot) {
    const on = !/off|disable|deactivate|stop/.test(copilot[1])
    report.act(await toggleFloatingCopilot(on), { done: `Floating Screen Copilot ${on ? 'enabled' : 'disabled'}.`, icon: on ? 'auto_awesome' : 'block', label: `Copilot ${on ? 'ON' : 'OFF'}`, what: `turn the Copilot ${on ? 'on' : 'off'}`, needs: NEEDS.accessibility })
    return true
  }

  const shell = text.match(/^(?:run\s+shell|execute\s+command|sh\s+-c)\s+[`"']?([^`"'\n]+)[`"']?$/i)
  if (shell) {
    const command = shell[1].trim()
    const res = await executeShellCommand(command)
    const line = `Shell '${command}' (exit ${res?.exitCode}): ${(res?.output || '').slice(0, 800)}`
    if (res?.exitCode === 0) report.note(line, 'terminal', 'Shell Executed', { status: 'done' })
    else report.fail(line, 'terminal', 'Shell command failed')
    return true
  }
  return false
}
