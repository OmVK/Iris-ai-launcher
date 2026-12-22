export const SKILL_MACROS_STORAGE_KEY = 'iris_skill_macros_v1'
export const MAX_SKILL_MACROS = 16

export const DEFAULT_SKILL_MACROS = [
  {
    id: 'focus',
    name: 'Focus',
    icon: 'self_improvement',
    steps: { dnd: true, volume: 15, lockVault: true }
  },
  {
    id: 'drive',
    name: 'Drive',
    icon: 'directions_car',
    steps: { brightness: 90, volume: 75, launchHint: 'maps' }
  },
  {
    id: 'cinema',
    name: 'Cinema',
    icon: 'theaters',
    steps: { dnd: true, brightness: 60, volume: 70 }
  },
  {
    id: 'night',
    name: 'Night',
    icon: 'bedtime',
    steps: { dnd: true, brightness: 15, volume: 0, lockVault: true }
  }
]

function resolveStorage(storage) {
  if (storage && typeof storage.getItem === 'function') return storage
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage
  return null
}

export function loadSkillMacros(storage) {
  const store = resolveStorage(storage)
  if (!store) return [...DEFAULT_SKILL_MACROS]
  try {
    const raw = store.getItem(SKILL_MACROS_STORAGE_KEY)
    if (!raw) {
      store.setItem(SKILL_MACROS_STORAGE_KEY, JSON.stringify(DEFAULT_SKILL_MACROS))
      return [...DEFAULT_SKILL_MACROS]
    }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, MAX_SKILL_MACROS)
    }
  } catch {}
  return [...DEFAULT_SKILL_MACROS]
}

export function saveSkillMacros(macros, storage) {
  const capped = (Array.isArray(macros) ? macros : []).slice(0, MAX_SKILL_MACROS)
  const store = resolveStorage(storage)
  if (store) {
    try {
      store.setItem(SKILL_MACROS_STORAGE_KEY, JSON.stringify(capped))
    } catch {}
  }
  return capped
}

export function upsertSkillMacro(macro, storage) {
  if (!macro || !macro.name) return loadSkillMacros(storage)
  const current = loadSkillMacros(storage)
  const id = macro.id || `macro_${Date.now()}`
  const normalized = {
    id,
    name: String(macro.name).trim().slice(0, 24),
    icon: macro.icon || 'bolt',
    steps: macro.steps && typeof macro.steps === 'object' ? macro.steps : {}
  }
  const existingIdx = current.findIndex(m => m.id === id)
  let next
  if (existingIdx >= 0) {
    next = [...current]
    next[existingIdx] = normalized
  } else {
    next = [...current, normalized]
    if (next.length > MAX_SKILL_MACROS) {
      next = next.slice(next.length - MAX_SKILL_MACROS)
    }
  }
  return saveSkillMacros(next, storage)
}

export function deleteSkillMacro(id, storage) {
  const current = loadSkillMacros(storage)
  const next = current.filter(m => m.id !== id)
  return saveSkillMacros(next.length > 0 ? next : DEFAULT_SKILL_MACROS, storage)
}

export function findSkillMacroByName(query, macros) {
  if (!query || typeof query !== 'string') return null
  const normalizedQ = query
    .trim()
    .toLowerCase()
    .replace(/\b(mode|macro|routine|skill)\b/g, '')
    .trim()
  if (!normalizedQ) return null
  const list = Array.isArray(macros) ? macros : DEFAULT_SKILL_MACROS
  return (
    list.find(m => m.id.toLowerCase() === normalizedQ || m.name.toLowerCase() === normalizedQ) ||
    list.find(m => m.name.toLowerCase().includes(normalizedQ) || normalizedQ.includes(m.name.toLowerCase())) ||
    null
  )
}

export async function executeSkillMacro(macroOrName, deps = {}, storage) {
  const macros = loadSkillMacros(storage)
  const macro = typeof macroOrName === 'string'
    ? findSkillMacroByName(macroOrName, macros)
    : macroOrName

  if (!macro || !macro.steps) {
    return { ok: false, macroName: String(macroOrName || ''), executedSteps: 0, failedSteps: 0 }
  }

  const steps = macro.steps
  let executedSteps = 0
  let failedSteps = 0

  const runStep = async (fn) => {
    try {
      await fn()
      executedSteps++
    } catch {
      failedSteps++
    }
  }

  if (typeof steps.dnd === 'boolean' && typeof deps.setDoNotDisturb === 'function') {
    await runStep(() => deps.setDoNotDisturb(steps.dnd))
  }

  if (typeof steps.volume === 'number' && typeof deps.setVolumeLevel === 'function') {
    const vol = Math.max(0, Math.min(100, Math.round(steps.volume)))
    await runStep(() => deps.setVolumeLevel(vol, 'music'))
  }

  if (typeof steps.brightness === 'number' && typeof deps.setBrightness === 'function') {
    const br = Math.max(5, Math.min(100, Math.round(steps.brightness)))
    await runStep(() => deps.setBrightness(br))
  }

  if (typeof steps.flashlight === 'boolean' && typeof deps.setFlashlight === 'function') {
    await runStep(() => deps.setFlashlight(steps.flashlight))
  }

  if (steps.lockVault && typeof deps.lockVault === 'function') {
    await runStep(() => deps.lockVault())
  }

  if (steps.launchPackageId && typeof deps.launchApp === 'function') {
    await runStep(() => deps.launchApp(steps.launchPackageId, steps.launchAppLabel || steps.launchPackageId))
  } else if (steps.launchHint && Array.isArray(deps.installedApps) && typeof deps.launchApp === 'function') {
    const hint = steps.launchHint.toLowerCase()
    const match = deps.installedApps.find(a =>
      !a.isClone && (
        (a.packageId || '').toLowerCase().includes(hint) ||
        (a.label || '').toLowerCase().includes(hint)
      )
    )
    if (match) {
      await runStep(() => deps.launchApp(match.packageId, match.label))
    }
  }

  return {
    ok: executedSteps > 0 || failedSteps === 0,
    macroName: macro.name,
    executedSteps,
    failedSteps
  }
}
