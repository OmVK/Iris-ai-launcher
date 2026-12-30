export const PERSONAL_DATA_KEYS = [
  'iris_day_tasks',
  'iris_voice_notes',
  'iris_assistant_sessions',
  'iris_memory_vault',
  'iris_long_term_memory_v1',
  'iris_custom_voice_macros',
  'iris_split_app_pairs',
]

const identity = (item) => {
  const id = item?.id ?? item
  return typeof id === 'object' ? JSON.stringify(id) : String(id)
}

function mergeLists(current, saved) {
  const savedIds = new Set(saved.map(identity))
  return [...current.filter(item => !savedIds.has(identity(item))), ...saved]
}

function mergeChats(current, saved) {
  const savedById = new Map(saved.map(chat => [identity(chat), JSON.stringify(chat.log)]))
  const kept = current
    .filter(chat => Array.isArray(chat?.log) && chat.log.length > 1)
    .map(chat => savedById.has(identity(chat)) && savedById.get(identity(chat)) !== JSON.stringify(chat.log)
      ? { ...chat, id: `${chat.id}_before_restore` }
      : chat)
  return mergeLists(kept, saved)
}

function mergeFiles(current, saved) {
  const merged = { ...current, ...saved }
  for (const [path, node] of Object.entries(saved)) {
    const existing = current[path]
    if (node?.type === 'dir' && existing?.type === 'dir') {
      merged[path] = { ...node, children: [...new Set([...(existing.children || []), ...(node.children || [])])] }
    }
  }
  return merged
}

export function mergeSavedData(key, currentJson, savedJson) {
  const saved = JSON.parse(savedJson)
  let current = null
  try { current = JSON.parse(currentJson) } catch {}
  if (!current || typeof current !== 'object' || Array.isArray(current) !== Array.isArray(saved)) return savedJson
  if (key === 'iris_assistant_sessions') return JSON.stringify(mergeChats(current, saved))
  if (Array.isArray(saved)) return JSON.stringify(mergeLists(current, saved))
  return JSON.stringify(mergeFiles(current, saved))
}
