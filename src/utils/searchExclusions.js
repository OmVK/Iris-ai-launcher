export function appsKeptOutOfSearch() {
  const kept = new Set()
  for (const key of ['iris_locked_apps', 'iris_hidden_apps']) {
    try {
      const ids = JSON.parse(localStorage.getItem(key) || '[]')
      if (Array.isArray(ids)) ids.forEach(id => kept.add(id))
    } catch {}
  }
  return kept
}
